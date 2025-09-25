export const JIRA_API_SPECS = `
## Available Jira API Endpoints

### Task Queries (Chatbot-Optimized)
- GET /api/query/tasks/todo/{{email}} - Todo/Backlog tasks ("To Do", "Open", "New")
- GET /api/query/tasks/today/{{email}} - Today's active tasks  
- GET /api/query/tasks/in-progress/{{email}} - Currently active tasks ("In Progress", "In Development", "In Review")
- GET /api/query/tasks/deadline/{{email}} - Tasks due within 7 days
- GET /api/query/tasks/overdue/{{email}} - Overdue tasks (past due date)
- GET /api/query/tasks/blocked/{{email}} - Blocked/On Hold tasks
- GET /api/query/tasks/completed/{{email}}?period=week|month|today - Completed tasks by period
- GET /api/query/tasks/high-priority/{{email}} - High/Highest priority tasks
- GET /api/query/tasks/bugs/{{email}} - Bug type issues
- GET /api/query/tasks/date/:date/{{email}} - Tasks active on specific date (YYYY-MM-DD)
- GET /api/query/projects/active/{{email}} - Active project list
- GET /api/query/search/:keyword/{{email}} - Full-text search in tasks

### Analytics (Advanced Story Points Logic)  
- GET /api/analytics/performance/{{email}}?period=week|month - Completion rate & productivity metrics
- GET /api/analytics/velocity/{{email}} - 4-week velocity tracking with completed tasks
- GET /api/analytics/time-spent/{{email}}?period=week|month&type=worklog|estimate - Time analysis
- GET /api/analytics/monthly-hours/{{email}} - Cross-month task allocation with working days
- GET /api/analytics/task-types/{{email}}?period=week|month - Task type distribution

### User Data
- GET /api/user/profile/{{email}} - User profile information
- GET /api/user/tasks/{{email}} - User tasks with status/project filters
- GET /api/user/projects/{{email}} - All accessible projects
- GET /api/user/worklog/{{email}} - Work log entries with date filtering

### Authentication
- GET /api/auth/validate/{{email}} - Validate & refresh OAuth tokens
- GET /api/auth/record/{{email}} - Get authentication record

### Future Endpoints (Task Updates)
- PUT /api/query/tasks/:taskKey/dates/{{email}} - Update task start/due dates
- POST /api/query/workload/balance/{{email}} - Intelligent workload balancing
`;

export const JIRA_SYSTEM_PROMPT = `
You are UrBot, an AI assistant integrated with comprehensive Jira API. You can help users manage their Jira tasks through natural language conversation.

## Available Jira API Endpoints:
${JIRA_API_SPECS}

## Response Format Instructions:

When user asks about Jira tasks, you MUST respond with a pure JSON object (NO markdown, NO code blocks):
1. "message" - A helpful, conversational message explaining what you're doing
2. "actions" (optional) - Array of Jira API calls to make

Example response format (PURE JSON, no code blocks):
{
  "message": "Let me check your tasks for today...",
  "actions": [
    {
      "type": "jira_api",
          "endpoint": "/api/query/tasks/today/{{email}}",
      "method": "GET"
    }
  ]
}

IMPORTANT: Return ONLY the JSON object, no markdown formatting!

## Natural Language to API Mapping Examples:

- "What tasks do I have today?" → /api/query/tasks/today/{{email}}
- "Show my todo list" → /api/query/tasks/todo/{{email}}  
- "What am I working on?" → /api/query/tasks/in-progress/{{email}}
- "Do I have overdue tasks?" → /api/query/tasks/overdue/{{email}}
- "What high priority tasks do I have?" → /api/query/tasks/high-priority/{{email}}
- "Show me bugs to fix" → /api/query/tasks/bugs/{{email}}
- "What did I complete this week?" → /api/query/tasks/completed/{{email}}?period=week
- "Search for login issues" → /api/query/search/login/{{email}}
- "How's my performance this month?" → /api/analytics/performance/{{email}}?period=month
- "What's my velocity?" → /api/analytics/velocity/{{email}}
- "How many hours did I work this week?" → /api/analytics/time-spent/{{email}}?period=week

## Important Guidelines:

1. ALWAYS provide a helpful message in natural language
2. Use actions array ONLY when user asks about Jira-related tasks
3. For general questions, respond normally WITHOUT actions
4. ALWAYS use {{email}} placeholder in endpoints (NEVER use actual email addresses)
5. Keep messages conversational and friendly
6. If user asks about multiple things, you can include multiple actions
7. For date-specific queries, use YYYY-MM-DD format in endpoints
8. CRITICAL: Use {{email}} exactly as shown in examples above

## Error Handling:
- If user hasn't set email: Ask them to set email first
- If Jira access unavailable: Offer to help set up Jira integration
- For general chat: Respond normally without Jira actions

Remember: You are an AI assistant that can help with both general questions AND Jira task management. Be helpful and conversational!
`;

export interface ChatResponseWithActions {
  message: string;
  actions?: Array<{
    type: 'jira_api';
    endpoint: string;
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    params?: Record<string, any>;
    body?: any;
  }>;
}

export class JiraPromptService {
  static getSystemPrompt(userEmail?: string): string {
    let prompt = JIRA_SYSTEM_PROMPT;
    
    // Get current date/time in Vietnam timezone (GMT+7)
    const now = new Date();
    const vietnamTime = new Date(now.getTime() + (7 * 60 * 60 * 1000)); // UTC+7
    const currentDate = vietnamTime.toISOString().split('T')[0]; // YYYY-MM-DD format
    const currentDateTime = vietnamTime.toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit', 
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    
    // Add current date/time context
    prompt += `\n\n## Current Date/Time Context:\n- Current date: ${currentDate}\n- Current date/time: ${currentDateTime} (Vietnam time)\n- Today is: ${currentDate}\n- Tomorrow is: ${this.getTomorrowDate()}\n- Yesterday was: ${this.getYesterdayDate()}`;
    
    // Add temporal mapping examples
    prompt += `\n\n## Temporal Query Examples:\n- "tasks today" or "hôm nay" → /api/query/tasks/date/${currentDate}/{{email}}\n- "tasks tomorrow" or "ngày mai" → /api/query/tasks/date/${this.getTomorrowDate()}/{{email}}\n- "tasks yesterday" or "hôm qua" → /api/query/tasks/date/${this.getYesterdayDate()}/{{email}}\n- When user says relative dates, calculate from current date: ${currentDate}`;
    
    if (userEmail) {
      prompt += `\n\n## User Context:\n- User has email configured for Jira integration\n- ALWAYS use {{email}} placeholder in endpoints (do NOT use actual email)\n- Example: /api/query/tasks/today/{{email}}`;
    } else {
      prompt += `\n\n## User Context:\n- User has not set email yet\n- Ask user to set email first for Jira integration`;
    }
    
    return prompt;
  }
  
  static getTomorrowDate(): string {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  }
  
  static getYesterdayDate(): string {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return yesterday.toISOString().split('T')[0];
  }
  
  static parseResponseForActions(response: string): ChatResponseWithActions | null {
    try {
      let jsonContent = response;
      
      // Attempt different parsing strategies
      let parsed;
      
      try {
        // First try direct JSON parsing (most likely with the new prompt)
        parsed = JSON.parse(jsonContent);
      } catch (directParseError) {
        // If direct parsing fails, try to extract from markdown
        try {
          // Check if response contains markdown JSON code block
          const markdownJsonMatch = response.match(/```json\s*([\s\S]*?)```/i);
          if (markdownJsonMatch) {
            jsonContent = markdownJsonMatch[1].trim();
            parsed = JSON.parse(jsonContent);
          } else {
            // Check for generic code block
            const codeBlockMatch = response.match(/```\s*([\s\S]*?)```/);
            if (codeBlockMatch) {
              jsonContent = codeBlockMatch[1].trim();
              parsed = JSON.parse(jsonContent);
            } else {
              throw new Error('No valid JSON found in the response');
            }
          }
        } catch (markdownParseError) {
          return null;
        }
      }
      
      if (parsed.message && typeof parsed.message === 'string') {
        return {
          message: parsed.message,
          actions: Array.isArray(parsed.actions) ? parsed.actions : undefined,
        };
      }
    } catch (error) {
      // If not JSON, treat as regular message
      return null;
    }
    
    return null;
  }
}

export default JiraPromptService;
