import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import dotenv from 'dotenv';
import { DatabaseService } from './services/database';
import {
  corsOptions,
  helmetConfig,
  apiRateLimiter,
  chatRateLimiter,
  errorHandler,
  notFoundHandler,
} from './middleware/security';

// Import routes
import healthRoutes from './routes/health';
import chatRoutes from './routes/chat';
import userRoutes from './routes/user';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 30900;

// Security middleware
app.use(helmetConfig);
app.use(cors(corsOptions));

// Logging middleware
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
app.use('/api', apiRateLimiter);
app.use('/api/chat', chatRateLimiter);

// Health check route (no auth required)
app.use('/health', healthRoutes);
app.use('/api', healthRoutes);

// API routes (auth required)
app.use('/api/chat', chatRoutes);
app.use('/api/user', userRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'UrBot API',
    version: '1.1.1',
    status: 'running',
    documentation: '/api/info',
    health: '/health',
  });
});

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Graceful shutdown handler
const gracefulShutdown = async (signal: string) => {
  console.log(`\\n📴 ${signal} received. Starting graceful shutdown...`);

  try {
    const dbService = DatabaseService.getInstance();
    await dbService.disconnect();
    console.log('✅ Database disconnected');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error);
    process.exit(1);
  }
};

// Handle shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Start server
const startServer = async () => {
  try {
    // Validate required environment variables
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY environment variable is required');
    }

    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI environment variable is required');
    }

    // Connect to database
    const dbService = DatabaseService.getInstance();
    await dbService.connect(process.env.MONGODB_URI);

    // Start the server
    const server = app.listen(PORT, () => {
      console.log(`🚀 UrBot API Server running on port ${PORT}`);
      console.log(`🌐 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`📊 Health check: http://localhost:${PORT}/health`);
      console.log(`📚 API info: http://localhost:${PORT}/api/info`);
    });

    // Handle server errors
    server.on('error', (error: any) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use`);
      } else {
        console.error('❌ Server error:', error);
      }
      process.exit(1);
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server
startServer();