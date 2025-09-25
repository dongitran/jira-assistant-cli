import { Router } from 'express';
import {
  getUserProfile,
  updateUserSettings,
  updateModel,
  updateTemperature,
  updateUserEmail,
  getJiraStatus
} from '../controllers/userController';
import { authenticateUrBotKey, requireAuth } from '../middleware/auth';
import {
  validateUserSettings,
  validateModelUpdate,
  validateTemperatureUpdate
} from '../middleware/validation';

const router = Router();

// Apply authentication middleware to all user routes
router.use(authenticateUrBotKey);
router.use(requireAuth);

// GET /api/user/profile - Get user profile and settings
router.get('/profile', getUserProfile);

// PATCH /api/user/settings - Update user settings (bulk update)
router.patch('/settings', validateUserSettings, updateUserSettings);

// PATCH /api/user/model - Update AI model
router.patch('/model', validateModelUpdate, updateModel);

// PATCH /api/user/temperature - Update temperature setting
router.patch('/temperature', validateTemperatureUpdate, updateTemperature);

// PATCH /api/user/email - Update user email for Jira integration
router.patch('/email', updateUserEmail);

// GET /api/user/jira-status - Get Jira integration status
router.get('/jira-status', getJiraStatus);

export default router;
