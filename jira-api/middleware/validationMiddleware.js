/**
 * Validation Middleware
 * Provides common validation functions for API requests
 */

/**
 * Validates email format using regex
 * @param {string} email - Email to validate
 * @returns {boolean} - True if valid email format
 */
function isValidEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validates date format (YYYY-MM-DD)
 * @param {string} date - Date to validate
 * @returns {boolean} - True if valid date format
 */
function isValidDate(date) {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(date)) return false;
  
  // Check if it's a real date
  const dateObj = new Date(date);
  return dateObj instanceof Date && !isNaN(dateObj) && date === dateObj.toISOString().split('T')[0];
}

/**
 * Middleware to validate email parameter
 */
function validateEmail(req, res, next) {
  const { email } = req.params;
  
  if (!email) {
    const error = new Error('Email parameter is required');
    error.statusCode = 400;
    return next(error);
  }
  
  if (!isValidEmail(email)) {
    const error = new Error(`Invalid email format: ${email}`);
    error.statusCode = 400;
    return next(error);
  }
  
  next();
}

/**
 * Middleware to validate date parameter
 */
function validateDate(req, res, next) {
  const { date } = req.params;
  
  if (!date) {
    const error = new Error('Date parameter is required');
    error.statusCode = 400;
    return next(error);
  }
  
  if (!isValidDate(date)) {
    const error = new Error(`Invalid date format: ${date}. Expected YYYY-MM-DD format`);
    error.statusCode = 400;
    return next(error);
  }
  
  next();
}

/**
 * Middleware to validate task key parameter
 */
function validateTaskKey(req, res, next) {
  const { taskKey } = req.params;
  
  if (!taskKey) {
    const error = new Error('Task key parameter is required');
    error.statusCode = 400;
    return next(error);
  }
  
  // Jira task key format: PROJECT-NUMBER (e.g., URC-1234)
  const taskKeyRegex = /^[A-Z]+\-\d+$/;
  if (!taskKeyRegex.test(taskKey)) {
    const error = new Error(`Invalid task key format: ${taskKey}. Expected format: PROJECT-NUMBER (e.g., URC-1234)`);
    error.statusCode = 400;
    return next(error);
  }
  
  next();
}

/**
 * Middleware to validate request body for task date updates
 */
function validateTaskDateUpdate(req, res, next) {
  const { startDate, dueDate } = req.body;
  
  // Check if at least one date is provided
  if (!startDate && !dueDate) {
    const error = new Error('At least one date field is required (startDate or dueDate)');
    error.statusCode = 400;
    return next(error);
  }
  
  // Validate startDate if provided
  if (startDate && !isValidDate(startDate)) {
    const error = new Error(`Invalid startDate format: ${startDate}. Expected YYYY-MM-DD format`);
    error.statusCode = 400;
    return next(error);
  }
  
  // Validate dueDate if provided
  if (dueDate && !isValidDate(dueDate)) {
    const error = new Error(`Invalid dueDate format: ${dueDate}. Expected YYYY-MM-DD format`);
    error.statusCode = 400;
    return next(error);
  }
  
  // Validate date logic if both provided
  if (startDate && dueDate) {
    const start = new Date(startDate);
    const due = new Date(dueDate);
    
    if (start > due) {
      const error = new Error('Start date cannot be after due date');
      error.statusCode = 400;
      return next(error);
    }
  }
  
  next();
}

module.exports = {
  isValidEmail,
  isValidDate,
  validateEmail,
  validateDate,
  validateTaskKey,
  validateTaskDateUpdate
};
