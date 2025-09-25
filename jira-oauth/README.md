# 🔐 Jira OAuth Server

Enhanced Express.js server for handling Jira OAuth 2.0 authentication flow with MongoDB integration and advanced user management.

## Key Features

- **Enhanced User Management**: Full user profile collection with multi-workspace support
- **Token Health Monitoring**: Track token expiry and refresh status
- **Optional Webhook URL**: webhook_url parameter is optional

## Usage

### Start Authentication Flow

```bash
GET /auth/start?webhook_url=<url>&email=<email>&force_new=<true/false>
```

**Enhanced Query Parameters:**
- `webhook_url` (optional): URL to receive authentication result
- `email` (optional): Pre-identify user for workspace management
- `force_new` (optional): Force create new auth even if user exists

**Response:**
```json
{
  "auth_url": "https://auth.atlassian.com/authorize?...",
  "state": "uuid-string"
}
```

### Authentication Flow

1. Call `/auth/start` with optional webhook URL
2. User visits the returned `auth_url`
3. User authorizes your app on Atlassian
4. User gets redirected to `/auth/callback`
5. Server exchanges code for access token
6. Server stores authentication data in MongoDB
7. If webhook_url was provided, server sends token data to webhook


## 👨‍💻 Author

dongtran ✨

---

Made with ❤️ to make your work life easier!
