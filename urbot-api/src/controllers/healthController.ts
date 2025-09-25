import { Request, Response } from 'express';
import { DatabaseService } from '../services/database';
import { AVAILABLE_MODELS } from '../types';

export const healthCheck = (req: Request, res: Response): void => {
  const dbService = DatabaseService.getInstance();

  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    services: {
      database: {
        status: dbService.isHealthy() ? 'healthy' : 'unhealthy',
        connection: dbService.getConnectionStatus(),
      },
      gemini: {
        status: process.env.GEMINI_API_KEY ? 'configured' : 'not_configured',
        models: AVAILABLE_MODELS,
      },
    },
    environment: process.env.NODE_ENV || 'development',
    version: '1.1.1',
  };

  const statusCode = dbService.isHealthy() ? 200 : 503;
  res.status(statusCode).json(health);
};

export const apiInfo = (req: Request, res: Response): void => {
  res.json({
    name: 'UrBot API',
    version: '1.1.1',
    description: 'ExpressJS backend for UrBot CLI with Gemini AI and Jira integration',
    endpoints: {
      health: 'GET /health',
      chat: {
        stream: 'POST /api/chat/stream',
        history: 'GET /api/chat/history/:sessionId',
        clear: 'DELETE /api/chat/history/:sessionId',
      },
      user: {
        profile: 'GET /api/user/profile',
        settings: 'PATCH /api/user/settings',
        model: 'PATCH /api/user/model',
        temperature: 'PATCH /api/user/temperature',
      },
    },
    authentication: 'X-URBOT-KEY header required',
    models: AVAILABLE_MODELS,
  });
};