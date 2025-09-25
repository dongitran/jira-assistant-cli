const authService = require('../services/authService');
const JiraService = require('../services/jiraService');

async function validateAuth(req, res, next) {
  try {
    const { email } = req.params;
    const { workspace } = req.query;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const authData = await authService.validateAndRefreshToken(email, workspace);

    const jiraService = new JiraService();
    jiraService.setCredentials(authData.resource.url, authData.access_token, authData.resource.id);

    req.authData = authData;
    req.jiraService = jiraService;
    req.email = email;
    req.authId = authData.authId;

    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({
      error: 'Authentication failed',
      message: error.message
    });
  }
}

module.exports = { validateAuth };
