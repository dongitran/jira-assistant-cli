const moment = require('moment');

class FormatService {
  formatUser(user) {
    return {
      id: user.accountId,
      name: user.displayName,
      email: user.emailAddress,
      avatar: user.avatarUrls?.['48x48'],
      timezone: user.timeZone,
      active: user.active
    };
  }

  formatIssue(issue) {
    const fields = issue.fields;
    return {
      key: issue.key,
      id: issue.id,
      summary: fields.summary,
      description: fields.description,
      status: {
        name: fields.status.name,
        category: fields.status.statusCategory.name
      },
      priority: fields.priority ? {
        name: fields.priority.name,
        level: fields.priority.id
      } : null,
      issueType: {
        name: fields.issuetype.name,
        icon: fields.issuetype.iconUrl
      },
      assignee: fields.assignee ? {
        id: fields.assignee.accountId,
        name: fields.assignee.displayName,
        avatar: fields.assignee.avatarUrls?.['24x24']
      } : null,
      reporter: fields.reporter ? {
        id: fields.reporter.accountId,
        name: fields.reporter.displayName,
        avatar: fields.reporter.avatarUrls?.['24x24']
      } : null,
      project: {
        key: fields.project.key,
        name: fields.project.name
      },
      created: moment(fields.created).format('YYYY-MM-DD HH:mm:ss'),
      updated: moment(fields.updated).format('YYYY-MM-DD HH:mm:ss'),
      dueDate: fields.duedate ? moment(fields.duedate).format('YYYY-MM-DD') : null,
      labels: fields.labels || [],
      components: fields.components?.map(c => c.name) || [],
      fixVersions: fields.fixVersions?.map(v => v.name) || [],
      timeTracking: fields.timetracking ? {
        originalEstimate: fields.timetracking.originalEstimate,
        remainingEstimate: fields.timetracking.remainingEstimate,
        timeSpent: fields.timetracking.timeSpent
      } : null,
      url: `${issue.self.split('/rest/api')[0]}/browse/${issue.key}`
    };
  }

  formatProject(project) {
    return {
      id: project.id,
      key: project.key,
      name: project.name,
      description: project.description,
      lead: project.lead ? {
        id: project.lead.accountId,
        name: project.lead.displayName
      } : null,
      projectType: project.projectTypeKey,
      style: project.style,
      avatar: project.avatarUrls?.['48x48'],
      url: project.self.split('/rest/api')[0] + '/projects/' + project.key
    };
  }

  formatWorklog(worklog) {
    return {
      id: worklog.id,
      author: {
        id: worklog.author.accountId,
        name: worklog.author.displayName
      },
      timeSpent: worklog.timeSpent,
      timeSpentSeconds: worklog.timeSpentSeconds,
      started: moment(worklog.started).format('YYYY-MM-DD HH:mm:ss'),
      comment: worklog.comment
    };
  }

  formatSprint(sprint) {
    return {
      id: sprint.id,
      name: sprint.name,
      state: sprint.state,
      startDate: sprint.startDate ? moment(sprint.startDate).format('YYYY-MM-DD') : null,
      endDate: sprint.endDate ? moment(sprint.endDate).format('YYYY-MM-DD') : null,
      goal: sprint.goal
    };
  }

  formatTaskSummary(issues, title) {
    return {
      title,
      total: issues.length,
      tasks: issues.map(issue => ({
        key: issue.key,
        summary: issue.fields.summary,
        status: issue.fields.status.name,
        priority: issue.fields.priority?.name || 'None',
        assignee: issue.fields.assignee?.displayName || 'Unassigned',
        dueDate: issue.fields.duedate ? moment(issue.fields.duedate).format('YYYY-MM-DD') : null,
        url: `${issue.self.split('/rest/api')[0]}/browse/${issue.key}`
      }))
    };
  }

  formatTimeAnalysis(worklogs, period) {
    const totalSeconds = worklogs.reduce((sum, log) => sum + (log.timeSpentSeconds || 0), 0);
    const totalHours = Math.round((totalSeconds / 3600) * 100) / 100;
    
    return {
      period,
      totalHours,
      totalDays: Math.round((totalHours / 8) * 100) / 100,
      entries: worklogs.length,
      breakdown: worklogs.map(log => ({
        date: moment(log.started).format('YYYY-MM-DD'),
        hours: Math.round((log.timeSpentSeconds / 3600) * 100) / 100,
        task: log.issueKey,
        description: log.comment
      }))
    };
  }

  formatQuickAnswer(question, answer, data = null) {
    return {
      question,
      answer,
      timestamp: moment().format('YYYY-MM-DD HH:mm:ss'),
      data
    };
  }

  formatError(message, details = null) {
    return {
      error: true,
      message,
      details,
      timestamp: moment().format('YYYY-MM-DD HH:mm:ss')
    };
  }
}

module.exports = new FormatService();
