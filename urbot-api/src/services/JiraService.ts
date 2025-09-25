import axios, { AxiosInstance } from 'axios';
import { IUser } from '../models';

export interface JiraAction {
  type: 'jira_api';
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  params?: Record<string, any>;
  body?: any;
}

export class JiraService {
  private client: AxiosInstance;

  constructor(private baseUrl: string = 'http://localhost:30160') {
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  async validateUserAccess(email: string): Promise<boolean> {
    try {
      const response = await this.client.get(`/api/auth/validate/${email}`);
      return response.data.valid === true;
    } catch (error) {
      console.error('Jira access validation failed:', error);
      return false;
    }
  }

  async callJiraAPI(endpoint: string, email: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: any): Promise<any> {
    try {
      // Replace both :email and {{email}} placeholders with actual email
      let resolvedEndpoint = endpoint.replace(':email', email);
      resolvedEndpoint = resolvedEndpoint.replace('{{email}}', email);
      
      let response;
      switch (method) {
        case 'GET':
          response = await this.client.get(resolvedEndpoint);
          break;
        case 'POST':
          response = await this.client.post(resolvedEndpoint, body);
          break;
        case 'PUT':
          response = await this.client.put(resolvedEndpoint, body);
          break;
        case 'DELETE':
          response = await this.client.delete(resolvedEndpoint);
          break;
        default:
          throw new Error(`Unsupported HTTP method: ${method}`);
      }

      return response.data;
    } catch (error: any) {
      console.error('Jira API call failed:', {
        endpoint: endpoint.replace(':email', email).replace('{{email}}', email),
        method,
        error: error.message,
      });
      
      if (error.response) {
        throw new Error(`Jira API error (${error.response.status}): ${error.response.data?.message || error.message}`);
      }
      throw new Error(`Jira API connection failed: ${error.message}`);
    }
  }

  async executeJiraAction(action: JiraAction, email: string): Promise<any> {
    return this.callJiraAPI(action.endpoint, email, action.method, action.body);
  }

  async executeMultipleJiraActions(actions: JiraAction[], email: string): Promise<any[]> {
    const results = [];
    
    for (const action of actions) {
      try {
        const result = await this.executeJiraAction(action, email);
        results.push({
          action,
          success: true,
          data: result,
        });
      } catch (error) {
        results.push({
          action,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
    
    return results;
  }

  async checkJiraConnection(): Promise<boolean> {
    try {
      const response = await this.client.get('/health');
      return response.status === 200;
    } catch (error) {
      return false;
    }
  }
}

export default JiraService;
