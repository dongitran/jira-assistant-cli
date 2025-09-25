require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const database = require('./config/database');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const queryRoutes = require('./routes/query');
const analyticsRoutes = require('./routes/analytics');

const app = express();
const port = process.env.PORT || 3002;

// Rate limiter configuration based on environment
const getRateLimiterConfig = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  
  if (isProduction) {
    // Production: Strict limits
    return {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100, // 100 requests per IP
      message: {
        error: 'Too many requests from this IP, please try again later.',
        retryAfter: '15 minutes'
      }
    };
  } else {
    // Development/Local: Very relaxed limits
    return {
      windowMs: 1 * 60 * 1000, // 1 minute window
      max: 10000, // 10,000 requests per IP (virtually unlimited)
      message: {
        error: 'Rate limit exceeded in development mode',
        note: 'This should not happen in development'
      }
    };
  }
};

const limiter = rateLimit(getRateLimiterConfig());

app.use(helmet());
app.use(cors());
app.use(limiter);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.json({
    name: 'Jira Assistant API',
    version: '1.0.0',
    description: 'API service for Jira chatbot integration',
    endpoints: {
      auth: '/api/auth',
      user: '/api/user',
      query: '/api/query',
      analytics: '/api/analytics'
    },
    documentation: '/docs',
    health: '/health'
  });
});

app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    mongodb: database.getDb() ? 'connected' : 'disconnected'
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/query', queryRoutes);
app.use('/api/analytics', analyticsRoutes);

app.use(notFound);
app.use(errorHandler);

async function startServer() {
  try {
    await database.connect();
    
    app.listen(port, () => {
      const isProduction = process.env.NODE_ENV === 'production';
      const config = getRateLimiterConfig();
      
      console.log(`🚀 Jira Assistant API running on http://localhost:${port}`);
      console.log(`📚 API Documentation: http://localhost:${port}/docs`);
      console.log(`❤️  Health Check: http://localhost:${port}/health`);
      console.log('');
      console.log('⚙️  Configuration:');
      console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`   Rate Limit: ${config.max} requests per ${config.windowMs/60000} min${isProduction ? ' (STRICT)' : ' (RELAXED)'}`);
      console.log('');
      console.log('📋 Available Endpoints:');
      console.log('   Auth: /api/auth');
      console.log('   User: /api/user');
      console.log('   Query: /api/query');
      console.log('   Analytics: /api/analytics');
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await database.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await database.close();
  process.exit(0);
});

startServer();
