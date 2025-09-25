# 🚀 Jira Assistant CLI

> Comprehensive ecosystem for AI-powered Jira integration featuring CLI tools, APIs, and OAuth authentication services.

## 📦 Components

### 🤖 **UrBot CLI** (`urbot-cli/`)
Terminal chatbot powered by Google's Gemini AI for interactive conversations.
- **Tech Stack**: TypeScript, Gemini AI, Inquirer.js
- **Usage**: `npm install -g urbot-cli && urbot`

### 🔗 **Jira API** (`jira-api/`)
REST API service providing AI-ready Jira data integration with natural language processing.
- **Tech Stack**: Node.js, Express, MongoDB, JWT
- **Features**: 17+ endpoints, automatic token refresh, rate limiting

### 🔐 **Jira OAuth** (`jira-oauth/`)
OAuth 2.0 authentication server for secure Jira Cloud integration.
- **Tech Stack**: Express.js, MongoDB, Atlassian OAuth
- **Features**: Multi-workspace support, token health monitoring

### ⚡ **UrBot API** (`urbot-api/`)
Backend API server supporting UrBot CLI with Gemini AI integration.
- **Tech Stack**: TypeScript, Express, Gemini AI, Mongoose
- **Features**: Authentication, chat management, PM2 deployment

## 🎯 Quick Start

```bash
# Clone the repository
git clone https://github.com/dongitran/jira-assistant-cli.git
cd jira-assistant-cli

# Install UrBot CLI globally
cd urbot-cli && npm install -g .

# Start Jira API service
cd ../jira-api && npm install && npm start

# Start OAuth service
cd ../jira-oauth && npm install && npm start
```

## 🏗️ Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   UrBot CLI     │───▶│  Jira Assistant  │───▶│   Jira Cloud    │
│  (Terminal UI)  │    │       API        │    │   (OAuth 2.0)   │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌──────────────────┐
                       │     MongoDB      │
                       │ (Auth & Tokens)  │
                       └──────────────────┘
```

## 📋 Requirements

- **Node.js**: >= 16.0.0
- **MongoDB**: For authentication storage
- **Environment**: Gemini API key, Atlassian OAuth credentials

## 👨‍💻 Author

dongtran ✨

## 📄 License

MIT

---

Made with ❤️ to make your work life easier!
