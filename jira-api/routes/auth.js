const express = require('express');
const router = express.Router();
const authService = require('../services/authService');
const formatService = require('../services/formatService');
const { validateEmail } = require('../middleware/validationMiddleware');

router.get('/validate/:email', validateEmail, async (req, res, next) => {
  try {
    const { email } = req.params;
    const { workspace } = req.query;
    const authData = await authService.validateAndRefreshToken(email, workspace);
    
    res.json({
      valid: true,
      refreshed: authData.needsRefresh,
      resource: authData.resource,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

router.get('/record/:email', validateEmail, async (req, res, next) => {
  try {
    const { email } = req.params;
    const { workspace } = req.query;
    const record = await authService.getAuthByEmail(email, workspace);
    
    if (!record) {
      return res.status(404).json(formatService.formatError('Auth record not found'));
    }

    const safeRecord = {
      id: record._id,
      resources: record.resources,
      timestamp: record.timestamp,
      createdAt: record.createdAt,
      hasValidTokens: !!(record.access_token && record.refresh_token)
    };

    res.json(safeRecord);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
