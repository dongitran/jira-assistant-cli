# Jira Assistant API

🤖 **AI-Powered Jira Assistant API** for chatbot integration with clean, natural language responses.

## 🚀 Quick Start

```bash
cd jira-assistant-api
npm install
npm run dev
```

## 📋 Features

- ✅ **17+ REST Endpoints** - Comprehensive Jira data access
- 🔄 **Automatic Token Refresh** - JWT validation with 300s buffer and Atlassian OAuth refresh

## 🏗️ Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Chatbot AI    │───▶│  Jira Assistant  │───▶│   Jira Cloud    │
│                 │    │       API        │    │                 │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌──────────────────┐
                       │     MongoDB      │
                       │  (Auth Tokens)   │
                       └──────────────────┘
```

## 🏗️ Technical Architecture

### 🔄 Request Processing Flow
```
HTTP Request → Rate Limiter (100/15min) → Helmet Security → CORS → Auth Middleware → Route Handler
     ↓
Email Parameter → MongoDB Lookup → JWT Validation → Token Refresh → JiraService Setup
     ↓
JQL Generation → Atlassian API Call → Response Processing → Format Conversion → JSON Response
```

## 👨‍💻 Author

dongtran ✨

---

Made with ❤️ to make your work life easier!
