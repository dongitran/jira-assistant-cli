require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const { MongoClient } = require('mongodb');

const app = express();
const port = process.env.PORT || 3001;

// MongoDB setup
const mongoUri = process.env.MONGODB_URI;
const client = new MongoClient(mongoUri);
let db;

async function connectToMongo() {
  try {
    await client.connect();
    db = client.db();
    console.log('Connected successfully to MongoDB');
  } catch (error) {
    console.error('Could not connect to MongoDB', error);
    process.exit(1);
  }
}

connectToMongo();

app.use(cors());
app.use(express.json());

// API Key authentication middleware
const authenticateApiKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'] || req.headers['authorization']?.replace('Bearer ', '');
  
  if (!apiKey) {
    return res.status(401).json({ 
      error: 'API key required', 
      message: 'Please provide API key in x-api-key header or Authorization: Bearer <key>' 
    });
  }
  
  if (apiKey !== process.env.API_KEY) {
    return res.status(403).json({ 
      error: 'Invalid API key', 
      message: 'The provided API key is not valid' 
    });
  }
  
  next();
};

const pendingAuths = new Map();

const ATLASSIAN_AUTH_URL = 'https://auth.atlassian.com/authorize';
const ATLASSIAN_TOKEN_URL = 'https://auth.atlassian.com/oauth/token';

app.get('/auth/start', (req, res) => {
  const { webhook_url, email, force_new } = req.query;

  const state = uuidv4();
  pendingAuths.set(state, { 
    webhook_url, 
    email,
    force_new: force_new === 'true',
    timestamp: Date.now(),
    ip_address: req.ip,
    user_agent: req.get('user-agent')
  });

  const params = new URLSearchParams({
    audience: 'api.atlassian.com',
    client_id: process.env.JIRA_ATLASSIAN_CLIENT_ID,
    scope: 'read:jira-user read:jira-work manage:jira-project write:jira-work offline_access read:me',
    redirect_uri: process.env.JIRA_REDIRECT_URI,
    state: state,
    response_type: 'code',
    prompt: 'consent'
  });

  const authUrl = `${ATLASSIAN_AUTH_URL}?${params.toString()}`;

  res.json({
    auth_url: authUrl,
    state: state
  });
});

app.get('/auth/callback', async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.status(400).send(`Authentication failed: ${error}`);
  }

  if (!code || !state) {
    return res.status(400).send('Missing authorization code or state');
  }

  const authData = pendingAuths.get(state);
  if (!authData) {
    return res.status(400).send('Invalid or expired state');
  }

  pendingAuths.delete(state);

  try {
    const tokenResponse = await axios.post(ATLASSIAN_TOKEN_URL, {
      grant_type: 'authorization_code',
      client_id: process.env.JIRA_ATLASSIAN_CLIENT_ID,
      client_secret: process.env.JIRA_ATLASSIAN_CLIENT_SECRET,
      code: code,
      redirect_uri: process.env.JIRA_REDIRECT_URI
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    const { access_token, refresh_token, expires_in, scope } = tokenResponse.data;

    console.log('Getting user profile...');
    const userResponse = await axios.get('https://api.atlassian.com/me', {
      headers: {
        'Authorization': `Bearer ${access_token}`
      }
    });

    const resourcesResponse = await axios.get('https://api.atlassian.com/oauth/token/accessible-resources', {
      headers: {
        'Authorization': `Bearer ${access_token}`
      }
    });

    const resources = resourcesResponse.data;

    let jiraUser = null;
    if (resources.length > 0) {
      try {
        console.log('Getting Jira user details...');
        const jiraUserResponse = await axios.get(
          `https://api.atlassian.com/ex/jira/${resources[0].id}/rest/api/3/myself`,
          {
            headers: {
              'Authorization': `Bearer ${access_token}`
            }
          }
        );
        jiraUser = jiraUserResponse.data;
      } catch (jiraError) {
        console.error('Could not fetch Jira user details:', jiraError.message);
      }
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + expires_in * 1000);
    const refreshExpiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    const authResult = {
      email: userResponse.data.email,
      accountId: jiraUser?.accountId || userResponse.data.account_id,
      workspaceId: resources[0]?.id,
      workspaceName: resources[0]?.name,
      user: {
        email: userResponse.data.email,
        accountId: jiraUser?.accountId || userResponse.data.account_id,
        displayName: jiraUser?.displayName || userResponse.data.name,
        avatarUrl: jiraUser?.avatarUrls?.['48x48'] || userResponse.data.picture,
        timezone: jiraUser?.timeZone || 'UTC',
        locale: jiraUser?.locale || userResponse.data.locale,
        active: jiraUser?.active !== false
      },
      tokens: {
        access_token,
        refresh_token,
        expires_in,
        expires_at: expiresAt,
        refresh_expires_at: refreshExpiresAt,
        last_refreshed: now,
        refresh_count: 0,
        scopes: scope ? scope.split(' ') : []
      },
      resources: resources.map(r => ({
        ...r,
        isDefault: resources.length === 1
      })),
      metadata: {
        webhook_url: authData.webhook_url,
        status: 'active',
        ip_address: authData.ip_address,
        user_agent: authData.user_agent,
        auth_method: 'oauth2',
        created_via: 'jira-oauth-server'
      },
      timestamp: now.toISOString(),
      createdAt: now,
      updatedAt: now,
      lastUsedAt: now
    };

    if (db) {
      const collection = db.collection('authentications');
      
      if (authData.email && !authData.force_new) {
        const existingAuth = await collection.findOne({ 
          email: authData.email,
          workspaceId: resources[0]?.id
        });
        
        if (existingAuth) {
          console.log(`Updating existing auth for ${authData.email}`);
          await collection.updateOne(
            { _id: existingAuth._id },
            { 
              $set: {
                tokens: authResult.tokens,
                'metadata.status': 'active',
                updatedAt: now,
                lastUsedAt: now
              }
            }
          );
          authResult._id = existingAuth._id;
        } else {
          const insertResult = await collection.insertOne(authResult);
          authResult._id = insertResult.insertedId;
        }
      } else {
        const insertResult = await collection.insertOne(authResult);
        authResult._id = insertResult.insertedId;
      }
      
      console.log(`Auth saved for user: ${authResult.user.email} (${authResult._id})`);
    }

    if (authData.webhook_url) {
      const webhookPayload = {
        authId: authResult._id?.toString(),
        user: {
          email: authResult.user.email,
          displayName: authResult.user.displayName,
          accountId: authResult.user.accountId
        },
        resources: authResult.resources,
        expires_in: authResult.tokens.expires_in,
        timestamp: authResult.timestamp
      };
      
      await axios.post(authData.webhook_url, webhookPayload, {
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }

    res.send(`
            <html>
                <head>
                    <title>Authentication Successful</title>
                    <style>
                        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
                               max-width: 600px; margin: 50px auto; padding: 20px; }
                        .success { color: #22c55e; }
                        .info { background: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0; }
                        .user-info { margin: 10px 0; }
                        code { background: #374151; color: #f9fafb; padding: 2px 6px; border-radius: 4px; }
                    </style>
                </head>
                <body>
                    <h2 class="success">✅ Authentication Successful!</h2>
                    <div class="info">
                        <div class="user-info"><strong>User:</strong> ${authResult.user.displayName}</div>
                        <div class="user-info"><strong>Email:</strong> ${authResult.user.email}</div>
                        <div class="user-info"><strong>Workspace:</strong> ${authResult.resources[0]?.name || 'N/A'}</div>
                        <div class="user-info"><strong>Auth ID:</strong> <code>${authResult._id}</code></div>
                    </div>
                    <p>Your Jira authentication has been completed successfully.</p>
                    <p>${authData.webhook_url ? '✅ Authentication data has been sent to your webhook URL.' : '✅ Authentication data has been stored.'}</p>
                    <p><em>You can now close this window.</em></p>
                </body>
            </html>
        `);

  } catch (error) {
    console.error('Error during token exchange:', error.response?.data || error.message);

    if (authData.webhook_url) {
      try {
        await axios.post(authData.webhook_url, {
          error: 'Authentication failed',
          details: error.response?.data || error.message
        });
      } catch (webhookError) {
        console.error('Failed to send error to webhook:', webhookError.message);
      }
    }

    res.status(500).send(`
            <html>
                <head><title>Authentication Failed</title></head>
                <body>
                    <h2>❌ Authentication Failed</h2>
                    <p>There was an error during the authentication process.</p>
                    <p>Error: ${error.response?.data?.error || error.message}</p>
                </body>
            </html>
        `);
  }
});

app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    pending_auths: pendingAuths.size,
    mongodb_connected: !!db
  });
});

app.get('/api/users/:email', authenticateApiKey, async (req, res) => {
  try {
    const { email } = req.params;
    const collection = db.collection('authentications');
    
    const auths = await collection.find(
      { email: email },
      { projection: { 
        access_token: 0, 
        refresh_token: 0,
        'tokens.access_token': 0,
        'tokens.refresh_token': 0
      }}
    ).toArray();
    
    if (auths.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json({
      user: auths[0].user,
      workspaces: auths.map(auth => ({
        authId: auth._id,
        resources: auth.resources,
        status: auth.metadata?.status || 'active',
        createdAt: auth.createdAt,
        updatedAt: auth.updatedAt,
        lastUsedAt: auth.lastUsedAt,
        tokenHealth: {
          expires_at: auth.tokens?.expires_at,
          refresh_expires_at: auth.tokens?.refresh_expires_at,
          refresh_count: auth.tokens?.refresh_count || 0
        }
      })),
      total: auths.length
    });
  } catch (error) {
    console.error('Error fetching user:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/tokens/:authId/health', authenticateApiKey, async (req, res) => {
  try {
    const { authId } = req.params;
    const { ObjectId } = require('mongodb');
    const collection = db.collection('authentications');
    
    const auth = await collection.findOne(
      { _id: new ObjectId(authId) },
      { projection: { 
        access_token: 0, 
        refresh_token: 0,
        'tokens.access_token': 0,
        'tokens.refresh_token': 0
      }}
    );
    
    if (!auth) {
      return res.status(404).json({ error: 'Auth not found' });
    }
    
    const now = new Date();
    const accessExpiry = auth.tokens?.expires_at ? new Date(auth.tokens.expires_at) - now : 0;
    const refreshExpiry = auth.tokens?.refresh_expires_at ? new Date(auth.tokens.refresh_expires_at) - now : 0;
    
    const health = {
      authId,
      user: auth.user,
      status: auth.metadata?.status || 'unknown',
      tokenHealth: {
        access_token_expires_in: Math.max(0, Math.floor(accessExpiry / 1000)),
        refresh_token_expires_in_days: Math.max(0, Math.floor(refreshExpiry / (24 * 60 * 60 * 1000))),
        refresh_count: auth.tokens?.refresh_count || 0,
        last_refreshed: auth.tokens?.last_refreshed,
        needs_refresh: accessExpiry < 5 * 60 * 1000,
        needs_reauth: refreshExpiry < 7 * 24 * 60 * 60 * 1000,
        health_status: 
          refreshExpiry < 0 ? 'expired' :
          refreshExpiry < 7 * 24 * 60 * 60 * 1000 ? 'critical' :
          refreshExpiry < 30 * 24 * 60 * 60 * 1000 ? 'warning' : 'healthy'
      },
      lastUsedAt: auth.lastUsedAt,
      updatedAt: auth.updatedAt
    };
    
    res.json(health);
  } catch (error) {
    console.error('Error checking token health:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/tokens/expiring', authenticateApiKey, async (req, res) => {
  try {
    const collection = db.collection('authentications');
    const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    
    const expiringAuths = await collection.find(
      { 
        'tokens.refresh_expires_at': { $lt: sevenDaysFromNow },
        'metadata.status': 'active'
      },
      { projection: { 
        access_token: 0, 
        refresh_token: 0,
        'tokens.access_token': 0,
        'tokens.refresh_token': 0
      }}
    ).toArray();
    
    res.json({
      total: expiringAuths.length,
      tokens: expiringAuths.map(auth => ({
        authId: auth._id,
        user: auth.user,
        expires_at: auth.tokens?.refresh_expires_at,
        days_until_expiry: Math.floor(
          (new Date(auth.tokens?.refresh_expires_at) - new Date()) / (24 * 60 * 60 * 1000)
        ),
        workspace: auth.resources?.[0]?.name
      }))
    });
  } catch (error) {
    console.error('Error fetching expiring tokens:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});



setInterval(() => {
  const now = Date.now();
  const expiredTime = 10 * 60 * 1000;

  for (const [state, data] of pendingAuths.entries()) {
    if (now - data.timestamp > expiredTime) {
      pendingAuths.delete(state);
    }
  }
}, 5 * 60 * 1000);

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down gracefully...');
  if (client) {
    await client.close();
  }
  process.exit(0);
});

app.listen(port, () => {
  console.log(`Jira OAuth server running on http://localhost:${port}`);
  console.log(`Callback URL: http://localhost:${port}/auth/callback`);
  console.log(`Health check: http://localhost:${port}/health`);
  console.log(`Start auth: http://localhost:${port}/auth/start (webhook_url is now optional)`);
});
