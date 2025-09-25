const axios = require('axios');
const moment = require('moment');

class JiraService {
  constructor() {
    this.baseURL = null;
    this.accessToken = null;
  }

  setCredentials(baseURL, accessToken, cloudId = null) {
    this.baseURL = baseURL;
    this.accessToken = accessToken;
    this.cloudId = cloudId;
  }

  async makeRequest(endpoint, method = 'GET', data = null) {
    try {
      const baseUrl = this.cloudId
        ? `https://api.atlassian.com/ex/jira/${this.cloudId}`
        : this.baseURL;

      const config = {
        method,
        url: `${baseUrl}/rest/api/3${endpoint}`,
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        }
      };

      if (data) {
        config.data = data;
      }

      const response = await axios(config);
      return response.data;
    } catch (error) {
      console.error(`Jira API error for ${endpoint}:`, error.response?.data || error.message);
      throw error;
    }
  }

  async getCurrentUser() {
    return await this.makeRequest('/myself');
  }

  async searchIssues(jql, fields = null, maxResults = 100) {
    const params = new URLSearchParams({
      jql,
      maxResults: maxResults.toString()
    });

    if (fields) {
      params.append('fields', fields);
    }

    return await this.makeRequest(`/search?${params.toString()}`);
  }

  async getIssue(issueKey, fields = null) {
    const params = fields ? `?fields=${fields}` : '';
    return await this.makeRequest(`/issue/${issueKey}${params}`);
  }

  async updateIssue(issueKey, updateData) {
    return await this.makeRequest(`/issue/${issueKey}`, 'PUT', updateData);
  }

  async getProjects() {
    return await this.makeRequest('/project');
  }

  async getProject(projectKey) {
    return await this.makeRequest(`/project/${projectKey}`);
  }

  async getWorklog(issueKey) {
    return await this.makeRequest(`/issue/${issueKey}/worklog`);
  }

  async getUserWorklog(accountId, startDate, endDate) {
    const jql = `worklogAuthor = "${accountId}" AND worklogDate >= "${startDate}" AND worklogDate <= "${endDate}"`;
    return await this.searchIssues(jql, 'worklog,summary,key');
  }

  async getAssignableUsers(project) {
    return await this.makeRequest(`/user/assignable/search?project=${project}`);
  }

  async getBoardsForProject(projectKey) {
    try {
      const response = await axios.get(`${this.baseURL}/rest/agile/1.0/board`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Accept': 'application/json'
        },
        params: {
          projectKeyOrId: projectKey
        }
      });
      return response.data;
    } catch (error) {
      console.error('Error getting boards:', error.response?.data || error.message);
      return { values: [] };
    }
  }

  async getActiveSprints(boardId) {
    try {
      const response = await axios.get(`${this.baseURL}/rest/agile/1.0/board/${boardId}/sprint`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Accept': 'application/json'
        },
        params: {
          state: 'active'
        }
      });
      return response.data;
    } catch (error) {
      console.error('Error getting sprints:', error.response?.data || error.message);
      return { values: [] };
    }
  }

  async getSprintIssues(sprintId) {
    try {
      const response = await axios.get(`${this.baseURL}/rest/agile/1.0/sprint/${sprintId}/issue`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Accept': 'application/json'
        }
      });
      return response.data;
    } catch (error) {
      console.error('Error getting sprint issues:', error.response?.data || error.message);
      return { issues: [] };
    }
  }

  buildJQL(filters) {
    const conditions = [];

    if (filters.assignee) {
      conditions.push(`assignee = "${filters.assignee}"`);
    }

    if (filters.status) {
      if (Array.isArray(filters.status)) {
        conditions.push(`status IN (${filters.status.map(s => `"${s}"`).join(',')})`);
      } else {
        conditions.push(`status = "${filters.status}"`);
      }
    }

    if (filters.project) {
      conditions.push(`project = "${filters.project}"`);
    }

    if (filters.issueType) {
      conditions.push(`issuetype = "${filters.issueType}"`);
    }

    if (filters.priority) {
      conditions.push(`priority = "${filters.priority}"`);
    }

    if (filters.dateRange) {
      if (filters.dateRange.start) {
        conditions.push(`created >= "${filters.dateRange.start}"`);
      }
      if (filters.dateRange.end) {
        conditions.push(`created <= "${filters.dateRange.end}"`);
      }
    }

    if (filters.text) {
      conditions.push(`text ~ "${filters.text}"`);
    }

    return conditions.join(' AND ');
  }
}

module.exports = JiraService;
