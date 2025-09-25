import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../types';
import { User } from '../models';
import JiraService from '../services/JiraService';

export const getUserProfile = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;

  try {
    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
      return;
    }

    res.json({
      id: user._id,
      urbotKey: user.urbotKey.slice(0, 8) + '***', // Mask the key
      username: user.username,
      email: user.email,
      settings: user.settings,
      createdAt: user.createdAt,
      lastActiveAt: user.lastActiveAt,
    });
  } catch (error) {
    console.error('Get user profile error:', error);
    res.status(500).json({
      error: 'PROFILE_ERROR',
      message: 'Failed to retrieve user profile.',
    });
  }
};

export const updateUserSettings = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const { settings } = req.body;

  try {
    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
      return;
    }

    // Update only provided settings
    if (settings.model !== undefined) {
      user.settings.model = settings.model;
    }
    if (settings.temperature !== undefined) {
      user.settings.temperature = settings.temperature;
    }
    if (settings.maxTokens !== undefined) {
      user.settings.maxTokens = settings.maxTokens;
    }

    await user.save();

    res.json({
      success: true,
      settings: user.settings,
      message: 'Settings updated successfully.',
    });
  } catch (error) {
    console.error('Update user settings error:', error);
    res.status(500).json({
      error: 'SETTINGS_ERROR',
      message: 'Failed to update user settings.',
    });
  }
};

export const updateModel = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const { model } = req.body;

  try {
    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
      return;
    }

    user.settings.model = model;
    await user.save();

    res.json({
      success: true,
      model: user.settings.model,
      message: `Model updated to ${model}.`,
    });
  } catch (error) {
    console.error('Update model error:', error);
    res.status(500).json({
      error: 'MODEL_ERROR',
      message: 'Failed to update model.',
    });
  }
};

export const updateTemperature = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const { temperature } = req.body;

  try {
    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
      return;
    }

    user.settings.temperature = temperature;
    await user.save();

    res.json({
      success: true,
      temperature: user.settings.temperature,
      message: `Temperature updated to ${temperature}.`,
    });
  } catch (error) {
    console.error('Update temperature error:', error);
    res.status(500).json({
      error: 'TEMPERATURE_ERROR',
      message: 'Failed to update temperature.',
    });
  }
};

export const updateUserEmail = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const { email } = req.body;

  try {
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({
        error: 'INVALID_EMAIL',
        message: 'Please provide a valid email address.',
      });
      return;
    }

    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
      return;
    }

    // Update email and check Jira access
    user.email = email.toLowerCase().trim();
    
    // Check if user has Jira access
    const jiraService = new JiraService();
    const hasJiraAccess = await jiraService.validateUserAccess(user.email);
    user.jiraEnabled = hasJiraAccess;
    
    await user.save();

    res.json({
      success: true,
      email: user.email,
      jiraEnabled: user.jiraEnabled,
      message: hasJiraAccess 
        ? 'Email updated successfully. Jira integration is now available!' 
        : 'Email updated successfully. Jira access not found - you may need to complete OAuth setup.',
    });
  } catch (error) {
    console.error('Update email error:', error);
    res.status(500).json({
      error: 'EMAIL_ERROR',
      message: 'Failed to update email.',
    });
  }
};

export const getJiraStatus = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;

  try {
    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
      return;
    }

    let jiraServiceHealthy = false;
    let jiraAccessValid = false;
    let oauthUrl = null;

    try {
      const jiraService = new JiraService();
      jiraServiceHealthy = await jiraService.checkJiraConnection();
      
      if (jiraServiceHealthy && user.email) {
        jiraAccessValid = await jiraService.validateUserAccess(user.email);
        
        if (!jiraAccessValid) {
          // Generate OAuth URL for setup
          oauthUrl = `http://localhost:3001/auth/start?email=${encodeURIComponent(user.email)}`;
        }
      }
    } catch (error) {
      console.error('Jira status check error:', error);
    }

    res.json({
      hasEmail: !!user.email,
      email: user.email,
      jiraEnabled: user.jiraEnabled,
      jiraServiceHealthy,
      jiraAccessValid,
      oauthUrl,
      status: !user.email 
        ? 'EMAIL_REQUIRED'
        : !jiraServiceHealthy
        ? 'JIRA_SERVICE_UNAVAILABLE'
        : !jiraAccessValid
        ? 'OAUTH_REQUIRED'
        : 'READY',
      message: !user.email
        ? 'Please set your email first to enable Jira integration.'
        : !jiraServiceHealthy
        ? 'Jira service is currently unavailable.'
        : !jiraAccessValid
        ? 'Jira access not found. Please complete OAuth setup.'
        : 'Jira integration is ready!',
    });
  } catch (error) {
    console.error('Get Jira status error:', error);
    res.status(500).json({
      error: 'JIRA_STATUS_ERROR',
      message: 'Failed to check Jira status.',
    });
  }
};
