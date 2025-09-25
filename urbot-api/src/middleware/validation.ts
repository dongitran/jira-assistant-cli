import { body, param, query, validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';
import { AVAILABLE_MODELS } from '../types';

export const handleValidationErrors = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid request parameters.',
      details: errors.array(),
    });
    return;
  }
  next();
};

export const validateChatMessage = [
  body('message')
    .isString()
    .trim()
    .isLength({ min: 1, max: 4000 })
    .withMessage('Message must be between 1 and 4000 characters'),
  body('sessionId')
    .isString()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Session ID is required and must be less than 100 characters'),
  handleValidationErrors,
];

export const validateModelUpdate = [
  body('model')
    .isIn(AVAILABLE_MODELS)
    .withMessage(`Model must be one of: ${AVAILABLE_MODELS.join(', ')}`),
  handleValidationErrors,
];

export const validateTemperatureUpdate = [
  body('temperature')
    .isFloat({ min: 0, max: 1 })
    .withMessage('Temperature must be a number between 0 and 1'),
  handleValidationErrors,
];

export const validateUserSettings = [
  body('settings.model')
    .optional()
    .isIn(AVAILABLE_MODELS)
    .withMessage(`Model must be one of: ${AVAILABLE_MODELS.join(', ')}`),
  body('settings.temperature')
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage('Temperature must be a number between 0 and 1'),
  body('settings.maxTokens')
    .optional()
    .isInt({ min: 100, max: 4000 })
    .withMessage('Max tokens must be between 100 and 4000'),
  handleValidationErrors,
];

export const validateSessionId = [
  param('sessionId')
    .isString()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Session ID must be between 1 and 100 characters'),
  handleValidationErrors,
];