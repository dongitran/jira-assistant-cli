const formatService = require('../services/formatService');

function errorHandler(err, req, res, next) {
  console.error('Error:', err);

  // Axios errors từ external APIs
  if (err.response && err.response.status) {
    const status = err.response.status;
    const message = err.response.data?.errorMessages?.[0] || err.response.data?.message || err.message;
    
    return res.status(status).json(formatService.formatError(message, err.response.data));
  }

  // Authentication errors
  if (err.message && err.message.includes('Authentication record not found')) {
    return res.status(404).json(formatService.formatError('User not found or not authenticated', {
      details: err.message,
      code: 'AUTH_NOT_FOUND'
    }));
  }

  // Token refresh errors
  if (err.message && err.message.includes('Failed to refresh access token')) {
    return res.status(401).json(formatService.formatError('Token refresh failed', {
      details: err.message,
      code: 'TOKEN_REFRESH_FAILED'
    }));
  }

  // JWT decode errors
  if (err.message && err.message.includes('Invalid JWT token')) {
    return res.status(401).json(formatService.formatError('Invalid token format', {
      details: err.message,
      code: 'INVALID_JWT'
    }));
  }

  // Custom status code from validation middleware
  if (err.statusCode) {
    return res.status(err.statusCode).json(formatService.formatError(err.message, {
      code: err.code || 'VALIDATION_ERROR'
    }));
  }

  // Email validation errors
  if (err.message && (err.message.includes('Invalid email format') || err.message.includes('malformed email'))) {
    return res.status(400).json(formatService.formatError('Invalid email format', {
      details: err.message,
      code: 'INVALID_EMAIL'
    }));
  }

  // MongoDB validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json(formatService.formatError('Validation error', err.message));
  }

  // MongoDB cast errors (invalid ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json(formatService.formatError('Invalid ID format'));
  }

  // Generic server error
  res.status(500).json(formatService.formatError('Internal server error', err.message));
}

function notFound(req, res) {
  res.status(404).json(formatService.formatError(`Route ${req.originalUrl} not found`));
}

module.exports = { errorHandler, notFound };
