import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { User } from '../models';
import { AuthenticatedRequest } from '../types';

export const authenticateUrBotKey = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const urbotKey = req.headers['x-urbot-key'] as string;

    if (!urbotKey) {
      res.status(401).json({
        error: 'MISSING_URBOT_KEY',
        message: 'URBOT_KEY is required. Please set the X-URBOT-KEY header.',
        hint: 'Set environment variable URBOT_KEY and ensure your CLI is configured properly.',
      });
      return;
    }

    if (urbotKey.length < 8) {
      res.status(401).json({
        error: 'INVALID_URBOT_KEY',
        message: 'URBOT_KEY must be at least 8 characters long.',
      });
      return;
    }

    // Find or create user with this URBOT_KEY
    let user = await User.findOne({ urbotKey, isActive: true });

    if (!user) {
      // Auto-create user for new URBOT_KEY
      user = new User({
        urbotKey,
        settings: {
          model: 'gemini-2.5-flash',
          temperature: 0.7,
          maxTokens: 2000,
        },
      });
      await user.save();
    }

    // Update last active timestamp
    await user.updateLastActive();

    // Attach user to request
    (req as AuthenticatedRequest).user = {
      id: (user._id as mongoose.Types.ObjectId).toString(),
      urbotKey: user.urbotKey,
      username: user.username,
    };

    next();
  } catch (error) {
    console.error('Authentication error:', error);
    res.status(500).json({
      error: 'AUTH_ERROR',
      message: 'Internal server error during authentication.',
    });
  }
};

export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const authReq = req as AuthenticatedRequest;

  if (!authReq.user) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Authentication required.',
    });
    return;
  }

  next();
};