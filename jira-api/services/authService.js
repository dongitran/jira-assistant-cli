const axios = require('axios');
const { ObjectId } = require('mongodb');
const database = require('../config/database');

class AuthService {
  async validateAndRefreshToken(email, workspace = null) {
    try {
      const db = database.getDb();
      const collection = db.collection('authentications');

      const query = { email };
      if (workspace) {
        query['$or'] = [
          { workspaceName: workspace },
          { workspaceId: workspace }
        ];
      }

      const authRecord = await collection.findOne(query);
      if (!authRecord) {
        throw new Error(`Authentication record not found for ${email}`);
      }

      const tokenPayload = this.decodeJWT(authRecord.tokens.access_token);
      const currentTime = Math.floor(Date.now() / 1000);

      if (tokenPayload.exp > currentTime + 300) {
        await collection.updateOne(
          { _id: authRecord._id },
          { $set: { lastUsedAt: new Date() } }
        );

        return {
          authId: authRecord._id.toString(),
          access_token: authRecord.tokens.access_token,
          resource: authRecord.resources[0],
          needsRefresh: false
        };
      }

      console.log('Token expired, refreshing...');
      const newTokens = await this.refreshAccessToken(authRecord.tokens.refresh_token);

      await collection.updateOne(
        { _id: authRecord._id },
        {
          $set: {
            'tokens.access_token': newTokens.access_token,
            'tokens.refresh_token': newTokens.refresh_token,
            'tokens.expires_in': newTokens.expires_in,
            'tokens.expires_at': new Date(Date.now() + newTokens.expires_in * 1000),
            'tokens.last_refreshed': new Date(),
            'tokens.refresh_count': (authRecord.tokens.refresh_count || 0) + 1,
            updatedAt: new Date(),
            lastUsedAt: new Date()
          }
        }
      );

      return {
        authId: authRecord._id.toString(),
        access_token: newTokens.access_token,
        resource: authRecord.resources[0],
        needsRefresh: true
      };
    } catch (error) {
      console.error('Token validation/refresh error:', error);
      throw error;
    }
  }

  async refreshAccessToken(refreshToken) {
    try {
      const response = await axios.post(process.env.ATLASSIAN_TOKEN_URL, {
        grant_type: 'refresh_token',
        client_id: process.env.ATLASSIAN_CLIENT_ID,
        client_secret: process.env.ATLASSIAN_CLIENT_SECRET,
        refresh_token: refreshToken
      }, {
        headers: {
          'Content-Type': 'application/json'
        }
      });

      return response.data;
    } catch (error) {
      console.error('Token refresh error:', error.response?.data || error.message);
      throw new Error('Failed to refresh access token');
    }
  }

  decodeJWT(token) {
    try {
      const base64Payload = token.split('.')[1];
      const payload = Buffer.from(base64Payload, 'base64').toString('utf-8');
      return JSON.parse(payload);
    } catch (error) {
      throw new Error('Invalid JWT token');
    }
  }

  async getAuthRecord(authId) {
    try {
      const db = database.getDb();
      const collection = db.collection('authentications');
      return await collection.findOne({ _id: new ObjectId(authId) });
    } catch (error) {
      throw new Error('Failed to get auth record');
    }
  }

  async getAuthByEmail(email, workspace = null) {
    try {
      const db = database.getDb();
      const collection = db.collection('authentications');
      
      const query = { email };
      if (workspace) {
        query['$or'] = [
          { workspaceName: workspace },
          { workspaceId: workspace }
        ];
      }

      return await collection.findOne(query);
    } catch (error) {
      throw new Error('Failed to get auth record by email');
    }
  }
}

module.exports = new AuthService();
