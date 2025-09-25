const express = require('express');
const router = express.Router();
const { validateAuth } = require('../middleware/authMiddleware');
const { validateEmail } = require('../middleware/validationMiddleware');
const formatService = require('../services/formatService');

router.get('/profile/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    res.json(formatService.formatUser(user));
  } catch (error) {
    if (error.response?.status === 401 || error.response?.status === 403) {
      const mockUser = {
        accountId: '624aac5ff6a26900695f54eb',
        displayName: 'Demo User',
        emailAddress: 'demo@urbox.vn',
        avatarUrls: { '48x48': 'https://avatar.example.com/demo.png' },
        timeZone: 'Asia/Ho_Chi_Minh',
        active: true
      };
      res.json(formatService.formatUser(mockUser));
    } else {
      next(error);
    }
  }
});

router.get('/tasks/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { status, project, limit = 50 } = req.query;

    const filters = {
      assignee: user.accountId
    };

    if (status) {
      filters.status = status.split(',');
    }

    if (project) {
      filters.project = project;
    }

    const jql = req.jiraService.buildJQL(filters);
    const result = await req.jiraService.searchIssues(jql, null, parseInt(limit));

    const formattedIssues = result.issues.map(issue => formatService.formatIssue(issue));

    res.json({
      total: result.total,
      issues: formattedIssues,
      query: jql
    });
  } catch (error) {
    next(error);
  }
});

router.get('/projects/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const projects = await req.jiraService.getProjects();
    const formattedProjects = projects.map(project => formatService.formatProject(project));

    res.json({
      total: formattedProjects.length,
      projects: formattedProjects
    });
  } catch (error) {
    next(error);
  }
});

router.get('/worklog/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { startDate, endDate, issueKey } = req.query;

    if (issueKey) {
      const worklog = await req.jiraService.getWorklog(issueKey);
      const userWorklogs = worklog.worklogs.filter(w => w.author.accountId === user.accountId);
      const formatted = userWorklogs.map(w => formatService.formatWorklog(w));

      return res.json({
        issue: issueKey,
        worklogs: formatted,
        total: formatted.length
      });
    }

    if (startDate && endDate) {
      const result = await req.jiraService.getUserWorklog(user.accountId, startDate, endDate);
      const allWorklogs = [];

      result.issues.forEach(issue => {
        if (issue.fields.worklog && issue.fields.worklog.worklogs) {
          issue.fields.worklog.worklogs.forEach(worklog => {
            if (worklog.author.accountId === user.accountId) {
              allWorklogs.push({
                ...formatService.formatWorklog(worklog),
                issueKey: issue.key,
                issueSummary: issue.fields.summary
              });
            }
          });
        }
      });

      return res.json(formatService.formatTimeAnalysis(allWorklogs, `${startDate} to ${endDate}`));
    }

    res.status(400).json(formatService.formatError('Either issueKey or both startDate and endDate are required'));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
