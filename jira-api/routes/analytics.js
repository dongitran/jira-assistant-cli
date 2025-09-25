const express = require('express');
const { validateEmail } = require('../middleware/validationMiddleware');const router = express.Router();
const moment = require('moment');
const { validateAuth } = require('../middleware/authMiddleware');
const formatService = require('../services/formatService');
const dateService = require('../services/dateService');

router.get('/performance/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { period = 'month' } = req.query;

    let startDate;
    if (period === 'week') {
      startDate = moment().startOf('week').format('YYYY-MM-DD');
    } else if (period === 'month') {
      startDate = moment().startOf('month').format('YYYY-MM-DD');
    } else {
      startDate = moment().subtract(30, 'days').format('YYYY-MM-DD');
    }

    const completedJql = `assignee = "${user.accountId}" AND status IN ("Done", "Closed", "Resolved") AND resolved >= "${startDate}"`;
    const activeJql = `assignee = "${user.accountId}" AND status NOT IN ("Done", "Closed", "Resolved")`;

    const [completed, active] = await Promise.all([
      req.jiraService.searchIssues(completedJql),
      req.jiraService.searchIssues(activeJql)
    ]);

    const performance = {
      period,
      completed: completed.total,
      active: active.total,
      completionRate: completed.total > 0 ? Math.round((completed.total / (completed.total + active.total)) * 100) : 0,
      productivity: completed.total > 10 ? 'High' : completed.total > 5 ? 'Medium' : 'Low'
    };

    res.json(performance);
  } catch (error) {
    next(error);
  }
});

router.get('/velocity/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const weeks = [];

    for (let i = 0; i < 4; i++) {
      const weekStart = moment().subtract(i, 'weeks').startOf('week').format('YYYY-MM-DD');
      const weekEnd = moment().subtract(i, 'weeks').endOf('week').format('YYYY-MM-DD');

      const jql = `assignee = "${user.accountId}" AND status IN ("Done", "Closed", "Resolved") AND resolved >= "${weekStart}" AND resolved <= "${weekEnd}"`;
      const result = await req.jiraService.searchIssues(jql);

      weeks.push({
        week: `Week ${i + 1}`,
        completed: result.total,
        period: `${weekStart} to ${weekEnd}`
      });
    }

    const avgVelocity = Math.round(weeks.reduce((sum, week) => sum + week.completed, 0) / weeks.length);

    res.json({
      averageVelocity: avgVelocity,
      weeklyBreakdown: weeks
    });
  } catch (error) {
    next(error);
  }
});

router.get('/time-spent/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { period = 'week', type = 'worklog' } = req.query;

    let startDate, endDate;
    if (period === 'today') {
      startDate = endDate = moment().format('YYYY-MM-DD');
    } else if (period === 'week') {
      startDate = moment().startOf('week').format('YYYY-MM-DD');
      endDate = moment().endOf('week').format('YYYY-MM-DD');
    } else if (period === 'month') {
      startDate = moment().startOf('month').format('YYYY-MM-DD');
      endDate = moment().endOf('month').format('YYYY-MM-DD');
    }

    if (type === 'estimate') {
      const jql = `assignee = "${user.accountId}" AND (duedate >= "${startDate}" AND duedate <= "${endDate}" OR (duedate IS EMPTY AND status NOT IN ("Done", "Closed", "Resolved")))`;
      const result = await req.jiraService.searchIssues(jql, 'summary,key,status,issuetype,subtasks,duedate,created,customfield_10016');

      let totalEstimateHours = 0;
      const breakdown = [];

      result.issues.forEach(issue => {
        const hasSubtasks = issue.fields.subtasks && issue.fields.subtasks.length > 0;
        const isSubtask = issue.fields.issuetype.subtask;

        if (!hasSubtasks || isSubtask) {
          if (issue.fields.customfield_10016) {
            const storyPoints = issue.fields.customfield_10016;
            const hours = storyPoints * 2;
            const estimateText = storyPoints + ' SP';

            totalEstimateHours += hours;

            breakdown.push({
              key: issue.key,
              summary: issue.fields.summary,
              estimate: estimateText,
              hours: hours,
              storyPoints: storyPoints,
              status: issue.fields.status.name,
              type: issue.fields.issuetype.name,
              isSubtask: isSubtask,
              hasSubtasks: hasSubtasks,
              dueDate: issue.fields.duedate ? moment(issue.fields.duedate).format('YYYY-MM-DD') : null,
              created: moment(issue.fields.created).format('YYYY-MM-DD')
            });
          }
        }
      });

      return res.json({
        period,
        type: 'estimate',
        totalHours: Math.round(totalEstimateHours * 100) / 100,
        totalDays: Math.round((totalEstimateHours / 8) * 100) / 100,
        entries: breakdown.length,
        breakdown
      });
    }

    const result = await req.jiraService.getUserWorklog(user.accountId, startDate, endDate);
    const allWorklogs = [];

    result.issues.forEach(issue => {
      if (issue.fields.worklog && issue.fields.worklog.worklogs) {
        issue.fields.worklog.worklogs.forEach(worklog => {
          if (worklog.author.accountId === user.accountId) {
            allWorklogs.push({
              ...worklog,
              issueKey: issue.key,
              issueSummary: issue.fields.summary
            });
          }
        });
      }
    });

    const totalHours = allWorklogs.reduce((sum, log) => sum + (log.timeSpentSeconds || 0), 0) / 3600;

    res.json({
      period,
      type: 'worklog',
      totalHours: Math.round(totalHours * 100) / 100,
      totalDays: Math.round((totalHours / 8) * 100) / 100,
      entries: allWorklogs.length,
      breakdown: allWorklogs.map(log => ({
        date: moment(log.started).format('YYYY-MM-DD'),
        hours: Math.round((log.timeSpentSeconds / 3600) * 100) / 100,
        task: log.issueKey,
        summary: log.issueSummary,
        description: log.comment
      }))
    });
  } catch (error) {
    next(error);
  }
});



router.get('/monthly-hours/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { month = 'current', includeCompleted = 'true' } = req.query;
    
    // Get current month period for filtering
    const currentMonth = dateService.getCurrentMonthPeriod();
    
    // Build JQL to get tasks that might overlap with current month
    // Include tasks that were created before or during current month
    // and are either not completed or completed after current month started
    let jql = `assignee = "${user.accountId}" AND created <= "${currentMonth.endDate}"`;
    
    if (includeCompleted === 'false') {
      jql += ` AND status NOT IN ("Done", "Closed", "Resolved")`;
    } else {
      // Include completed tasks only if they were completed after current month started
      jql += ` AND (status NOT IN ("Done", "Closed", "Resolved") OR resolved >= "${currentMonth.startDate}")`;
    }
    
    const result = await req.jiraService.searchIssues(jql, 'summary,key,status,issuetype,subtasks,duedate,created,customfield_10016,resolved');
    
    let totalMonthlyHours = 0;
    const breakdown = [];
    const crossMonthTasks = [];
    
    result.issues.forEach(issue => {
      const hasSubtasks = issue.fields.subtasks && issue.fields.subtasks.length > 0;
      const isSubtask = issue.fields.issuetype.subtask;
      
      // Only process tasks that have story points and follow the story points logic
      // (exclude parents with subtasks to avoid double counting)
      if (!hasSubtasks || isSubtask) {
        if (issue.fields.customfield_10016) {
          const storyPoints = issue.fields.customfield_10016;
          const startDate = issue.fields.created;
          const endDate = issue.fields.duedate || moment().format('YYYY-MM-DD');
          
          // Calculate monthly hours using our date service
          const calculation = dateService.calculateMonthlyHours(storyPoints, startDate, endDate);
          
          // Only include if it contributes hours to current month
          if (calculation.monthlyHours > 0) {
            totalMonthlyHours += calculation.monthlyHours;
            
            const taskData = {
              key: issue.key,
              summary: issue.fields.summary,
              storyPoints: storyPoints,
              status: issue.fields.status.name,
              type: issue.fields.issuetype.name,
              isSubtask: isSubtask,
              hasSubtasks: hasSubtasks,
              startDate: moment(startDate).format('YYYY-MM-DD'),
              endDate: moment(endDate).format('YYYY-MM-DD'),
              dueDate: issue.fields.duedate ? moment(issue.fields.duedate).format('YYYY-MM-DD') : null,
              resolvedDate: issue.fields.resolved ? moment(issue.fields.resolved).format('YYYY-MM-DD') : null,
              monthlyHours: calculation.monthlyHours,
              totalHours: calculation.totalHours,
              totalWorkingDays: calculation.totalWorkingDays,
              currentMonthWorkingDays: calculation.currentMonthWorkingDays,
              calculation: calculation.calculation,
              spansMultipleMonths: dateService.spansMultipleMonths(startDate, endDate)
            };
            
            breakdown.push(taskData);
            
            // Track cross-month tasks separately for analysis
            if (taskData.spansMultipleMonths) {
              crossMonthTasks.push(taskData);
            }
          }
        }
      }
    });
    
    // Sort breakdown by monthly hours descending
    breakdown.sort((a, b) => b.monthlyHours - a.monthlyHours);
    
    res.json({
      period: currentMonth.monthName,
      type: 'monthly-hours',
      totalMonthlyHours: Math.round(totalMonthlyHours * 100) / 100,
      totalMonthlyDays: Math.round((totalMonthlyHours / 8) * 100) / 100,
      entries: breakdown.length,
      crossMonthTasksCount: crossMonthTasks.length,
      breakdown,
      crossMonthTasks,
      summary: {
        currentMonth: currentMonth.monthName,
        totalTasksAnalyzed: result.total,
        tasksWithStoryPoints: breakdown.length,
        tasksSpanningMultipleMonths: crossMonthTasks.length,
        averageMonthlyHoursPerTask: breakdown.length > 0 ? Math.round((totalMonthlyHours / breakdown.length) * 100) / 100 : 0
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/task-types/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { period = 'month' } = req.query;

    let startDate;
    if (period === 'week') {
      startDate = moment().startOf('week').format('YYYY-MM-DD');
    } else if (period === 'month') {
      startDate = moment().startOf('month').format('YYYY-MM-DD');
    } else {
      startDate = moment().subtract(30, 'days').format('YYYY-MM-DD');
    }

    const jql = `assignee = "${user.accountId}" AND resolved >= "${startDate}"`;
    const result = await req.jiraService.searchIssues(jql, 'issuetype');

    const typeCount = {};
    result.issues.forEach(issue => {
      const type = issue.fields.issuetype.name;
      typeCount[type] = (typeCount[type] || 0) + 1;
    });

    res.json({
      period,
      breakdown: typeCount,
      total: result.total
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
