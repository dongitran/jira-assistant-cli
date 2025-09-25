const express = require('express');
const router = express.Router();
const moment = require('moment');
const { validateAuth } = require('../middleware/authMiddleware');
const { validateEmail, validateDate, validateTaskKey, validateTaskDateUpdate } = require('../middleware/validationMiddleware');
const formatService = require('../services/formatService');

router.get('/tasks/todo/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const jql = `assignee = "${user.accountId}" AND status IN ("To Do", "Open", "New", "Backlog")`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, "Todo Tasks"));
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/today/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const today = moment().format('YYYY-MM-DD');
    const jql = `assignee = "${user.accountId}" AND status IN ("In Progress", "In Review") AND (duedate = "${today}" OR updated >= "${today}")`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, "Today's Tasks"));
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/deadline/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const nextWeek = moment().add(7, 'days').format('YYYY-MM-DD');
    const jql = `assignee = "${user.accountId}" AND duedate <= "${nextWeek}" AND status NOT IN ("Done", "Closed", "Resolved")`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, "Tasks with Upcoming Deadlines"));
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/blocked/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const jql = `assignee = "${user.accountId}" AND status IN ("Blocked", "On Hold")`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, "Blocked Tasks"));
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/in-progress/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const jql = `assignee = "${user.accountId}" AND status IN ("In Progress", "In Development", "In Review")`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, "In Progress Tasks"));
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/completed/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { period = 'week' } = req.query;

    let startDate;
    if (period === 'today') {
      startDate = moment().format('YYYY-MM-DD');
    } else if (period === 'week') {
      startDate = moment().startOf('week').format('YYYY-MM-DD');
    } else if (period === 'month') {
      startDate = moment().startOf('month').format('YYYY-MM-DD');
    } else {
      startDate = moment().subtract(7, 'days').format('YYYY-MM-DD');
    }

    const jql = `assignee = "${user.accountId}" AND status IN ("Done", "Closed", "Resolved") AND resolved >= "${startDate}"`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, `Completed Tasks (${period})`));
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/high-priority/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const jql = `assignee = "${user.accountId}" AND priority IN ("Highest", "High") AND status NOT IN ("Done", "Closed", "Resolved")`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, "High Priority Tasks"));
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/bugs/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const jql = `assignee = "${user.accountId}" AND issuetype = "Bug" AND status NOT IN ("Done", "Closed", "Resolved")`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, "Bugs to Fix"));
  } catch (error) {
    next(error);
  }
});

router.get('/projects/active/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const jql = `assignee = "${user.accountId}" AND status NOT IN ("Done", "Closed", "Resolved")`;
    const result = await req.jiraService.searchIssues(jql, 'project');

    const projects = [...new Set(result.issues.map(issue => issue.fields.project.name))];

    res.json({
      projects: projects,
      totalTasks: result.total
    });
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/overdue/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const today = moment().format('YYYY-MM-DD');
    const jql = `assignee = "${user.accountId}" AND duedate < "${today}" AND status NOT IN ("Done", "Closed", "Resolved")`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, "Overdue Tasks"));
  } catch (error) {
    next(error);
  }
});

router.get('/search/:keyword/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { keyword } = req.params;
    const jql = `assignee = "${user.accountId}" AND text ~ "${keyword}"`;
    const result = await req.jiraService.searchIssues(jql);

    res.json(formatService.formatTaskSummary(result.issues, `Search Results: "${keyword}"`));
  } catch (error) {
    next(error);
  }
});

// NEW API: Get tasks by specific date
// GET /api/query/tasks/date/:date/:email
// Returns tasks where the task period (start date to due date) includes the specified date
router.get('/tasks/date/:date/:email', validateDate, validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { date } = req.params;
    // Date validation is now handled by validateDate middleware
    
    const targetDate = moment(date).format('YYYY-MM-DD');
    
    // JQL to find tasks where:
    // 1. Created date <= target date OR created is empty (task has started or creation date unknown)
    // 2. Due date >= target date (task is not finished) AND due date is NOT empty (must have due date)
    // 3. Task is assigned to current user
    // Note: Handle cases where created date is null (imported tasks)
    // Simplified JQL to include start date field
    const jql = `assignee = "${user.accountId}" AND duedate >= "${targetDate}" AND duedate IS NOT EMPTY`;
    
    const result = await req.jiraService.searchIssues(jql, 'summary,key,status,priority,assignee,duedate,created,customfield_10015,customfield_10016,resolved,issuetype,subtasks');
    
    // Filter and format results - apply Story Points logic to exclude parent tasks with subtasks
    const tasksOnDate = result.issues
      .filter(issue => {
        // Apply Story Points business logic (exclude parent tasks with subtasks)
        const hasSubtasks = issue.fields.subtasks && issue.fields.subtasks.length > 0;
        const isSubtask = issue.fields.issuetype.subtask;
        
        // Exclude parent tasks that have subtasks to avoid double counting
        if (hasSubtasks && !isSubtask) {
          return false; // Skip parent tasks with subtasks
        }
        
        // Second filter: Only include tasks that have due date
        const createdDate = issue.fields.created;
        const startDate = issue.fields.customfield_10015; // Start Date custom field
        const dueDate = issue.fields.duedate;
        
        if (!dueDate) {
          return false; // Skip tasks without due date
        }
        
        // Third filter: Check if target date falls between start and due date (inclusive)
        // Use start date if available, otherwise fall back to created date
        const due = moment(dueDate).format('YYYY-MM-DD');
        let isActive = false;
        
        const effectiveStartDate = startDate || createdDate;
        if (effectiveStartDate) {
          const start = moment(effectiveStartDate).format('YYYY-MM-DD');
          isActive = moment(targetDate).isSameOrAfter(start) && moment(targetDate).isSameOrBefore(due);
        } else {
          // If no start date at all, only check if target date <= due date
          isActive = moment(targetDate).isSameOrBefore(due);
        }
        
        
        return isActive;
      })
      .map(issue => {
        const createdDate = issue.fields.created ? moment(issue.fields.created).format('YYYY-MM-DD') : null;
        const startDate = issue.fields.customfield_10015 ? moment(issue.fields.customfield_10015).format('YYYY-MM-DD') : null;
        const dueDate = issue.fields.duedate ? moment(issue.fields.duedate).format('YYYY-MM-DD') : null;
        const resolvedDate = issue.fields.resolved ? moment(issue.fields.resolved).format('YYYY-MM-DD') : null;
        const storyPoints = issue.fields.customfield_10016 || 0;
        const hasSubtasks = issue.fields.subtasks && issue.fields.subtasks.length > 0;
        const isSubtask = issue.fields.issuetype.subtask;
        
        // Calculate date info using effective start date (start date field or created date)
        const effectiveStartDate = startDate || createdDate;
        const daysFromStart = effectiveStartDate ? moment(targetDate).diff(moment(effectiveStartDate), 'days') : null;
        const daysToDue = dueDate ? moment(dueDate).diff(moment(targetDate), 'days') : null;
        const taskDuration = (effectiveStartDate && dueDate) ? moment(dueDate).diff(moment(effectiveStartDate), 'days') + 1 : null;
        
        // Vietnamese public holidays (format: YYYY-MM-DD)
        const vietnameseHolidays = [
          // 2025 holidays
          '2025-01-01', // New Year
          '2025-01-28', // Tết Nguyên Đán (Lunar New Year) - Day 1
          '2025-01-29', // Tết Nguyên Đán - Day 2
          '2025-01-30', // Tết Nguyên Đán - Day 3
          '2025-01-31', // Tết Nguyên Đán - Day 4
          '2025-02-03', // Tết Nguyên Đán - Day 5
          '2025-04-18', // Hung Kings' Festival
          '2025-04-30', // Liberation Day
          '2025-05-01', // International Labor Day
          '2025-09-01', // National Day - Day 1 (Quốc khánh)
          '2025-09-02', // National Day - Day 2 (Quốc khánh)
          // Add more years/holidays as needed
        ];
        
        // Check if a date is a Vietnamese public holiday
        const isVietnameseHoliday = (date) => {
          const dateStr = moment(date).format('YYYY-MM-DD');
          return vietnameseHolidays.includes(dateStr);
        };
        
        // Calculate working days between start and due date (excluding weekends and Vietnamese holidays)
        const calculateWorkingDays = (start, end) => {
          if (!start || !end) return 1;
          let workingDays = 0;
          let current = moment(start);
          const endMoment = moment(end);
          
          while (current.isSameOrBefore(endMoment)) {
            // In moment.js: Sunday=0, Monday=1, Tuesday=2, Wednesday=3, Thursday=4, Friday=5, Saturday=6
            // Working days: Monday(1) to Friday(5) AND not a Vietnamese holiday
            if (current.day() >= 1 && current.day() <= 5 && !isVietnameseHoliday(current)) {
              workingDays++;
            }
            current.add(1, 'day');
          }
          return workingDays > 0 ? workingDays : 1;
        };
        
        // Calculate daily hours: (Story Points × 2) ÷ working days
        const totalTaskHours = storyPoints * 2;
        const workingDays = calculateWorkingDays(effectiveStartDate, dueDate);
        const dailyHours = (workingDays && workingDays > 0) ? totalTaskHours / workingDays : totalTaskHours;
        
        return {
          key: issue.key,
          summary: issue.fields.summary,
          status: issue.fields.status.name,
          priority: issue.fields.priority ? issue.fields.priority.name : 'None',
          assignee: issue.fields.assignee ? issue.fields.assignee.displayName : 'Unassigned',
          type: issue.fields.issuetype.name,
          createdDate: createdDate,
          startDate: startDate,
          dueDate: dueDate,
          resolvedDate: resolvedDate,
          storyPoints: storyPoints,
          totalTaskHours: totalTaskHours,
          workingDays: workingDays,
          dailyHours: Math.round(dailyHours * 100) / 100, // Round to 2 decimal places
          estimatedHours: storyPoints * 2, // Keep for backward compatibility
          hasSubtasks: hasSubtasks,
          isSubtask: isSubtask,
          url: `https://api.atlassian.com/ex/jira/${req.jiraService.resourceId}/browse/${issue.key}`,
          dateInfo: {
            targetDate: targetDate,
            isActiveOnDate: true, // All returned tasks are active on the target date
            daysFromStart: daysFromStart,
            daysToDue: daysToDue,
            taskDuration: taskDuration
          }
        };
      });
    
    // Calculate summary statistics
    const totalEstimatedHours = tasksOnDate.reduce((sum, task) => sum + task.estimatedHours, 0);
    const totalDailyHours = tasksOnDate.reduce((sum, task) => sum + task.dailyHours, 0);
    const completedTasks = tasksOnDate.filter(task => task.status === 'Done' || task.status === 'Closed' || task.status === 'Resolved');
    const activeTasks = tasksOnDate.filter(task => task.status !== 'Done' && task.status !== 'Closed' && task.status !== 'Resolved');
    
    res.json({
      title: `Tasks Active on ${targetDate} with Daily Hours Calculation`,
      date: targetDate,
      total: tasksOnDate.length,
      active: activeTasks.length,
      completed: completedTasks.length,
      totalEstimatedHours: totalEstimatedHours,
      totalDailyHours: Math.round(totalDailyHours * 100) / 100,
      totalEstimatedDays: Math.round((totalEstimatedHours / 8) * 100) / 100,
      totalDailyWorkingHours: Math.round((totalDailyHours / 8) * 100) / 100,
      tasks: tasksOnDate,
      criteria: {
        requiresBothDates: true,
        targetDate: targetDate,
        logic: "Tasks where startDate <= target_date <= dueDate",
        dailyHoursLogic: "Daily Hours = (Story Points × 2) ÷ Working Days (Mon-Fri, excluding Vietnamese holidays)",
        excludes: "Tasks without due date, parent tasks with subtasks (Story Points logic)",
        storyPointsLogic: "Excludes parent tasks that have subtasks to avoid double counting"
      },
      summary: {
        queryDate: targetDate,
        totalTasksFound: tasksOnDate.length,
        totalTasksFromJira: result.total,
        tasksFilteredOut: result.total - tasksOnDate.length,
        activeTasks: activeTasks.length,
        completedTasksOnDate: completedTasks.length,
        averageStoryPoints: tasksOnDate.length > 0 ? Math.round((tasksOnDate.reduce((sum, task) => sum + task.storyPoints, 0) / tasksOnDate.length) * 100) / 100 : 0,
        totalWorkload: {
          storyPoints: tasksOnDate.reduce((sum, task) => sum + task.storyPoints, 0),
          estimatedHours: totalEstimatedHours,
          dailyHours: Math.round(totalDailyHours * 100) / 100,
          estimatedDays: Math.round((totalEstimatedHours / 8) * 100) / 100,
          dailyWorkingHours: Math.round((totalDailyHours / 8) * 100) / 100
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

// NEW API: Update task dates
// PUT /api/query/tasks/:taskKey/dates/:email
// Updates start date and/or due date of a task
router.put('/tasks/:taskKey/dates/:email', validateTaskKey, validateEmail, validateTaskDateUpdate, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { taskKey } = req.params;
    const { startDate, dueDate } = req.body;
    // All validation is now handled by middleware
    
    // Check if task exists first
    try {
      const taskInfo = await req.jiraService.getIssue(taskKey);
      if (!taskInfo) {
        return res.status(404).json({
          error: `Task ${taskKey} not found`
        });
      }
    } catch (error) {
      return res.status(404).json({
        error: `Task ${taskKey} not found or access denied`,
        details: error.message
      });
    }
    
    // Prepare update fields
    const updateFields = {};
    
    // Add due date if provided
    if (dueDate) {
      updateFields.duedate = dueDate;
    }
    
    // Add start date if provided (using a common custom field ID)
    // Note: Start date field ID may vary per Jira instance
    // Common field IDs: customfield_10015, customfield_10016, customfield_10041, customfield_10063
    if (startDate) {
      // Try to find the start date field by checking task info
      updateFields.customfield_10015 = startDate; // Most common start date field
    }
    
    // Update the task
    try {
      const updateResponse = await req.jiraService.updateIssue(taskKey, {
        fields: updateFields
      });
      
      // Get updated task info
      const updatedTask = await req.jiraService.getIssue(taskKey, 'summary,key,status,duedate,created,customfield_10015,customfield_10016');
      
      // Format response
      const response = {
        success: true,
        taskKey: taskKey,
        summary: updatedTask.fields.summary,
        updatedFields: [],
        dates: {
          createdDate: moment(updatedTask.fields.created).format('YYYY-MM-DD'),
          startDate: updatedTask.fields.customfield_10015 ? moment(updatedTask.fields.customfield_10015).format('YYYY-MM-DD') : null,
          dueDate: updatedTask.fields.duedate ? moment(updatedTask.fields.duedate).format('YYYY-MM-DD') : null
        },
        storyPoints: updatedTask.fields.customfield_10016 || 0,
        url: `https://api.atlassian.com/ex/jira/${req.jiraService.resourceId}/browse/${taskKey}`,
        timestamp: new Date().toISOString()
      };
      
      // Track what was updated
      if (startDate) {
        response.updatedFields.push({ field: 'startDate', newValue: startDate, previousValue: 'unknown' });
      }
      if (dueDate) {
        response.updatedFields.push({ field: 'dueDate', newValue: dueDate, previousValue: 'unknown' });
      }
      
      res.json(response);
      
    } catch (updateError) {
      console.error('Failed to update task:', updateError);
      return res.status(500).json({
        error: 'Failed to update task dates',
        taskKey: taskKey,
        details: updateError.message,
        possibleCauses: [
          'Insufficient permissions to edit this task',
          'Task is in a status that prevents editing',
          'Start date custom field ID may be different for this Jira instance',
          'Field validation rules prevent the update'
        ]
      });
    }
    
  } catch (error) {
    console.error('Update task dates error:', error);
    next(error);
  }
});

// NEW API: Workload Balancer
// POST /api/query/workload/balance/:email
// Combines normalize + workload balancing functionality
router.post('/workload/balance/:email', validateEmail, validateAuth, async (req, res, next) => {
  try {
    const user = await req.jiraService.getCurrentUser();
    const { email } = req.params;
    const { startDate, endOfMonth } = req.body;
    
    // Validate input parameters
    if (!startDate) {
      return res.status(400).json({
        error: 'startDate is required in request body (format: YYYY-MM-DD)'
      });
    }
    
    // Validate date format
    if (!moment(startDate, 'YYYY-MM-DD', true).isValid()) {
      return res.status(400).json({
        error: 'Invalid startDate format. Use YYYY-MM-DD format.'
      });
    }
    
    const resetStartDate = startDate;
    const resetDueDate = moment(startDate).add(1, 'day').format('YYYY-MM-DD');
    const endMonth = endOfMonth || moment(startDate).endOf('month').format('YYYY-MM-DD');
    
    // Configuration constants
    const MIN_DAILY_HOURS = 8.0;  // Optimal threshold
    const MAX_DAILY_HOURS = 9.5;  // Acceptable upper limit
    const PROTECTED_STATUSES = ['Live', 'Done', 'In Testing', 'Testing'];
    
    // Helper functions
    const generateWorkingDays = (start, end) => {
      const days = [];
      const startMoment = moment(start);
      const endMoment = moment(end);
      for (let d = moment(startMoment); d.isSameOrBefore(endMoment); d.add(1, 'day')) {
        const dayOfWeek = d.day(); // 0=Sun, 6=Sat
        if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Exclude weekends
          days.push(d.format('YYYY-MM-DD'));
        }
      }
      return days;
    };
    
    const isProtectedTitle = (summary = '') => {
      const title = summary.trim();
      return title.startsWith('[Daily]') || title.startsWith('[Meeting]');
    };
    
    const getNextDate = (dateStr) => {
      return moment(dateStr).add(1, 'day').format('YYYY-MM-DD');
    };
    
    // Helper function follows workload_balancer.js logic
    
    const workingDays = generateWorkingDays(resetStartDate, endMonth);
    console.log(`🚀 Starting Workload Balancer API for ${email}`);
    console.log(`📅 Date range: ${resetStartDate} to ${endMonth} (${workingDays.length} working days)`);
    
    // PHASE 1: NORMALIZE TODO TASKS
    console.log('\n📋 PHASE 1: Normalizing TODO tasks...');
    
    const allTodoTasks = new Map(); // key -> task
    const normalizeResults = {
      scannedDays: workingDays.length,
      totalCollected: 0,
      resetTasks: 0,
      skippedTasks: 0,
      errors: []
    };
    
    // Collect all TODO tasks from all working days
    for (const day of workingDays) {
      try {
        // Get tasks for this date using existing API endpoint logic
        const targetDate = moment(day).format('YYYY-MM-DD');
        const jql = `assignee = "${user.accountId}" AND duedate >= "${targetDate}" AND duedate IS NOT EMPTY`;
        const result = await req.jiraService.searchIssues(jql, 'summary,key,status,priority,assignee,duedate,created,customfield_10015,customfield_10016,resolved,issuetype,subtasks');
        
        if (result && result.issues) {
          const eligibleTasks = result.issues
            .filter(issue => {
              // Apply same filtering logic as normalize script
              const hasSubtasks = issue.fields.subtasks && issue.fields.subtasks.length > 0;
              const isSubtask = issue.fields.issuetype.subtask;
              
              // Exclude parent tasks with subtasks
              if (hasSubtasks && !isSubtask) {
                return false;
              }
              
              return issue.fields.status.name === 'To Do' && 
                     !PROTECTED_STATUSES.includes(issue.fields.status.name) &&
                     !isProtectedTitle(issue.fields.summary);
            });
          
          // Add to map (deduplicate by key)
          for (const issue of eligibleTasks) {
            if (!allTodoTasks.has(issue.key)) {
              const createdDate = issue.fields.created ? moment(issue.fields.created).format('YYYY-MM-DD') : null;
              const startDate = issue.fields.customfield_10015 ? moment(issue.fields.customfield_10015).format('YYYY-MM-DD') : null;
              const dueDate = issue.fields.duedate ? moment(issue.fields.duedate).format('YYYY-MM-DD') : null;
              
              allTodoTasks.set(issue.key, {
                key: issue.key,
                summary: issue.fields.summary,
                status: issue.fields.status.name,
                startDate: startDate,
                createdDate: createdDate,
                dueDate: dueDate,
                storyPoints: issue.fields.customfield_10016 || 0
              });
            }
          }
        }
      } catch (error) {
        console.error(`❌ Failed to fetch tasks for ${day}:`, error.message);
        normalizeResults.errors.push(`fetch ${day}: ${error.message}`);
      }
    }
    
    normalizeResults.totalCollected = allTodoTasks.size;
    console.log(`📦 Collected ${normalizeResults.totalCollected} unique TODO tasks to normalize`);
    
    // Reset all collected tasks to resetStartDate → resetDueDate
    for (const [taskKey, task] of allTodoTasks.entries()) {
      try {
        // Check if already set correctly
        if (task.startDate === resetStartDate && task.dueDate === resetDueDate) {
          normalizeResults.skippedTasks++;
          continue;
        }
        
        // Update task dates using existing update logic
        const updateFields = {
          duedate: resetDueDate
        };
        
        if (resetStartDate) {
          updateFields.customfield_10015 = resetStartDate; // Start date field
        }
        
        await req.jiraService.updateIssue(taskKey, { fields: updateFields });
        normalizeResults.resetTasks++;
        
      } catch (error) {
        console.error(`❌ Failed to reset ${taskKey}:`, error.message);
        normalizeResults.errors.push(`reset ${taskKey}: ${error.message}`);
      }
    }
    
    console.log(`✅ Normalized ${normalizeResults.resetTasks} tasks, skipped ${normalizeResults.skippedTasks}`);
    
    // PHASE 2: WORKLOAD BALANCING (Following workload_balancer.js logic)
    console.log('\n🧠 PHASE 2: Day-by-day workload balancing...');
    
    const balanceResults = {
      analyzed: {},
      moved: [],
      errors: []
    };
    
    // Process each working day sequentially (same as workload_balancer.js)
    for (let i = 0; i < workingDays.length; i++) {
      const currentDate = workingDays[i];
      const nextDate = workingDays[i + 1] || endMonth; // Next working day or end of month
      
      console.log(`📅 Analyzing ${currentDate}...`);
      
      try {
        // Get tasks for current date using existing date API endpoint logic
        const targetDate = moment(currentDate).format('YYYY-MM-DD');
        const jql = `assignee = "${user.accountId}" AND duedate >= "${targetDate}" AND duedate IS NOT EMPTY`;
        const result = await req.jiraService.searchIssues(jql, 'summary,key,status,priority,assignee,duedate,created,customfield_10015,customfield_10016,resolved,issuetype,subtasks');
        
        const tasksOnDate = result.issues
          .filter(issue => {
            // Same filtering logic as date API
            const hasSubtasks = issue.fields.subtasks && issue.fields.subtasks.length > 0;
            const isSubtask = issue.fields.issuetype.subtask;
            if (hasSubtasks && !isSubtask) return false;
            
            const createdDate = issue.fields.created;
            const startDate = issue.fields.customfield_10015;
            const dueDate = issue.fields.duedate;
            if (!dueDate) return false;
            
            const due = moment(dueDate).format('YYYY-MM-DD');
            const effectiveStartDate = startDate || createdDate;
            let isActive = false;
            
            if (effectiveStartDate) {
              const start = moment(effectiveStartDate).format('YYYY-MM-DD');
              isActive = moment(targetDate).isSameOrAfter(start) && moment(targetDate).isSameOrBefore(due);
            } else {
              isActive = moment(targetDate).isSameOrBefore(due);
            }
            
            return isActive;
          })
          .map(issue => {
            // Same daily hours calculation as date API
            const storyPoints = issue.fields.customfield_10016 || 0;
            const createdDate = issue.fields.created;
            const startDate = issue.fields.customfield_10015;
            const dueDate = issue.fields.duedate;
            
            const effectiveStartDate = startDate || createdDate;
            let workingDays = 1;
            
            if (effectiveStartDate && dueDate) {
              const startMoment = moment(effectiveStartDate);
              const dueMoment = moment(dueDate);
              let days = 0;
              
              let current = moment(startMoment);
              while (current.isSameOrBefore(dueMoment)) {
                if (current.isoWeekday() >= 1 && current.isoWeekday() <= 5) {
                  const dateStr = current.format('YYYY-MM-DD');
                  const isHoliday = [
                    '2025-01-01', '2025-01-28', '2025-01-29', '2025-01-30', '2025-01-31', '2025-02-03',
                    '2025-04-18', '2025-04-30', '2025-05-01', '2025-09-01', '2025-09-02'
                  ].includes(dateStr);
                  
                  if (!isHoliday) {
                    days++;
                  }
                }
                current.add(1, 'day');
              }
              
              workingDays = days > 0 ? days : 1;
            }
            
            const totalTaskHours = storyPoints * 2;
            const dailyHours = totalTaskHours / workingDays;
            
            return {
              key: issue.key,
              summary: issue.fields.summary,
              status: issue.fields.status.name,
              priority: issue.fields.priority ? issue.fields.priority.name : 'None',
              storyPoints: storyPoints,
              totalTaskHours: totalTaskHours,
              workingDays: workingDays,
              dailyHours: Math.round(dailyHours * 100) / 100,
              startDate: startDate ? moment(startDate).format('YYYY-MM-DD') : null,
              dueDate: moment(dueDate).format('YYYY-MM-DD')
            };
          });
        
        const totalDailyHours = tasksOnDate.reduce((sum, task) => sum + task.dailyHours, 0);
        
        balanceResults.analyzed[currentDate] = {
          totalHours: Math.round(totalDailyHours * 100) / 100,
          totalTasks: tasksOnDate.length,
          needsOptimization: totalDailyHours > MAX_DAILY_HOURS
        };
        
        console.log(`   Total: ${totalDailyHours.toFixed(2)}h (${tasksOnDate.length} tasks)`);
        
        // Skip if within acceptable range (same as workload_balancer.js)
        if (totalDailyHours <= MAX_DAILY_HOURS) {
          const status = totalDailyHours <= MIN_DAILY_HOURS ? '✅ Optimal' : '🟡 Acceptable';
          console.log(`   ${status} (${totalDailyHours.toFixed(2)}h within ${MIN_DAILY_HOURS}h-${MAX_DAILY_HOURS}h range)\n`);
          balanceResults.analyzed[currentDate].finalHours = totalDailyHours;
          balanceResults.analyzed[currentDate].movedTasks = 0;
          continue;
        }
        
        console.log(`   ⚠️  Needs optimization (${totalDailyHours.toFixed(2)}h > ${MAX_DAILY_HOURS}h)`);
        
        // Get TODO tasks that can be moved (same filtering as workload_balancer.js)
        const movableTasks = tasksOnDate
          .filter(task => 
            task.status === 'To Do' && 
            !PROTECTED_STATUSES.includes(task.status) &&
            !isProtectedTitle(task.summary)
          )
          .sort((a, b) => (a.dailyHours || 0) - (b.dailyHours || 0)); // Smallest first!
        
        console.log(`   📋 Found ${movableTasks.length} TODO tasks to potentially move (sorted by hours: smallest first)`);
        
        let currentDayHours = totalDailyHours;
        let movedCount = 0;
        
        // Move tasks until we're within acceptable range (same as workload_balancer.js)
        for (const task of movableTasks) {
          if (currentDayHours <= MAX_DAILY_HOURS) {
            break;
          }
          
          // Extra guard: never move protected-titled tasks
          if (isProtectedTitle(task.summary)) {
            console.log(`   ⛔ Skipping protected task ${task.key} (title prefix)`);
            continue;
          }
          
          console.log(`   🔄 Moving ${task.key} (${task.dailyHours}h) to ${nextDate}...`);
          
          try {
            // Update task dates (due date = start date + 1 day, same as workload_balancer.js)
            const taskDueDate = getNextDate(nextDate);
            const updateFields = {
              duedate: taskDueDate,
              customfield_10015: nextDate
            };
            
            await req.jiraService.updateIssue(task.key, { fields: updateFields });
            
            // Update tracking
            currentDayHours -= task.dailyHours;
            movedCount++;
            
            balanceResults.moved.push({
              task: task.key,
              from: currentDate,
              to: nextDate,
              hours: task.dailyHours,
              priority: task.priority
            });
            
            console.log(`   ✅ Moved ${task.key} - Remaining: ${currentDayHours.toFixed(2)}h`);
            
          } catch (error) {
            console.error(`   ❌ Failed to move ${task.key}:`, error.message);
            balanceResults.errors.push(`move ${task.key}: ${error.message}`);
          }
        }
        
        console.log(`   📊 Final result: ${currentDayHours.toFixed(2)}h (moved ${movedCount} tasks)\n`);
        
        // Update the analyzed result with final hours
        balanceResults.analyzed[currentDate].finalHours = Math.round(currentDayHours * 100) / 100;
        balanceResults.analyzed[currentDate].movedTasks = movedCount;
        
      } catch (error) {
        console.error(`❌ Failed to analyze ${currentDate}:`, error.message);
        balanceResults.errors.push(`analyze ${currentDate}: ${error.message}`);
      }
    }
    
    // Generate comprehensive response
    const totalTasksMoved = balanceResults.moved.length;
    const totalHoursRedistributed = balanceResults.moved.reduce((sum, move) => sum + (move.hours || 0), 0);
    const totalErrors = normalizeResults.errors.length + balanceResults.errors.length;
    
    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      configuration: {
        startDate: resetStartDate,
        endDate: endMonth,
        workingDays: workingDays.length,
        minDailyHours: MIN_DAILY_HOURS,
        maxDailyHours: MAX_DAILY_HOURS,
        resetDates: {
          from: 'various',
          to: `${resetStartDate} → ${resetDueDate}`
        }
      },
      phase1_normalize: {
        scannedDays: normalizeResults.scannedDays,
        totalCollected: normalizeResults.totalCollected,
        tasksReset: normalizeResults.resetTasks,
        tasksSkipped: normalizeResults.skippedTasks,
        errors: normalizeResults.errors.length
      },
      phase2_balance: {
        daysAnalyzed: Object.keys(balanceResults.analyzed).length,
        tasksMoved: totalTasksMoved,
        hoursRedistributed: Math.round(totalHoursRedistributed * 100) / 100,
        errors: balanceResults.errors.length
      },
      summary: {
        totalWorkingDays: workingDays.length,
        totalTasksProcessed: normalizeResults.totalCollected,
        totalTasksReset: normalizeResults.resetTasks,
        totalTasksMoved: totalTasksMoved,
        totalHoursRedistributed: Math.round(totalHoursRedistributed * 100) / 100,
        totalErrors: totalErrors,
        status: totalErrors === 0 ? 'completed_successfully' : 'completed_with_errors'
      },
      dailyAnalysis: balanceResults.analyzed,
      errors: {
        normalize: normalizeResults.errors,
        balance: balanceResults.errors
      },
      message: totalErrors === 0 
        ? `✅ Successfully balanced workload for ${workingDays.length} working days. Reset ${normalizeResults.resetTasks} tasks and moved ${totalTasksMoved} tasks.`
        : `⚠️  Workload balancing completed with ${totalErrors} errors. Reset ${normalizeResults.resetTasks} tasks and moved ${totalTasksMoved} tasks.`
    });
    
  } catch (error) {
    console.error('Workload balancer API error:', error);
    next(error);
  }
});

module.exports = router;
