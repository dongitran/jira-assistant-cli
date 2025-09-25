import { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    urbotKey: string;
    username?: string;
  };
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

export interface StreamResponse {
  type: 'token' | 'done' | 'error';
  content?: string;
  error?: string;
}

export interface UserSettings {
  model: string;
  temperature: number;
  maxTokens?: number;
}

export interface ApiError {
  message: string;
  code: string;
  statusCode: number;
}

export const AVAILABLE_MODELS = [
  'gemini-2.5-flash',
  'gemini-1.5-pro',
  'gemini-1.5-flash',
  'gemini-1.0-pro',
] as const;

export type GeminiModel = typeof AVAILABLE_MODELS[number];