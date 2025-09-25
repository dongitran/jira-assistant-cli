import axios, { AxiosInstance, AxiosError } from 'axios';
import EventSource from 'eventsource';
import { UrBotConfig } from './config';

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface UserProfile {
  id: string;
  urbotKey: string;
  username?: string;
  email?: string;
  settings: {
    model: string;
    temperature: number;
    maxTokens?: number;
  };
  createdAt: string;
  lastActiveAt: string;
}

export interface StreamChunk {
  type: 'token' | 'done' | 'error';
  content?: string;
  error?: string;
}

export class UrBotApiClient {
  private client: AxiosInstance;
  private config: UrBotConfig;

  constructor(config: UrBotConfig) {
    this.config = config;
    this.client = axios.create({
      baseURL: config.serverUrl,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'X-URBOT-KEY': config.urbotKey,
      },
    });

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        console.error('API Error:', error.response?.data || error.message);
        return Promise.reject(error);
      }
    );
  }

  async healthCheck(): Promise<ApiResponse> {
    try {
      const response = await this.client.get('/health');
      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      return {
        success: false,
        error: this.extractErrorMessage(error),
      };
    }
  }

  async getUserProfile(): Promise<ApiResponse<UserProfile>> {
    try {
      const response = await this.client.get('/api/user/profile');
      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      return {
        success: false,
        error: this.extractErrorMessage(error),
      };
    }
  }

  async updateModel(model: string): Promise<ApiResponse> {
    try {
      const response = await this.client.patch('/api/user/model', { model });
      return {
        success: true,
        data: response.data,
        message: response.data.message,
      };
    } catch (error) {
      return {
        success: false,
        error: this.extractErrorMessage(error),
      };
    }
  }

  async updateTemperature(temperature: number): Promise<ApiResponse> {
    try {
      const response = await this.client.patch('/api/user/temperature', { temperature });
      return {
        success: true,
        data: response.data,
        message: response.data.message,
      };
    } catch (error) {
      return {
        success: false,
        error: this.extractErrorMessage(error),
      };
    }
  }

  async updateEmail(email: string): Promise<ApiResponse> {
    try {
      const response = await this.client.patch('/api/user/email', { email });
      return {
        success: true,
        data: response.data,
        message: response.data.message,
      };
    } catch (error) {
      return {
        success: false,
        error: this.extractErrorMessage(error),
      };
    }
  }

  async getJiraStatus(): Promise<ApiResponse> {
    try {
      const response = await this.client.get('/api/user/jira-status');
      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      return {
        success: false,
        error: this.extractErrorMessage(error),
      };
    }
  }

  async clearChatHistory(sessionId: string): Promise<ApiResponse> {
    try {
      const response = await this.client.delete(`/api/chat/history/${sessionId}`);
      return {
        success: true,
        data: response.data,
        message: response.data.message,
      };
    } catch (error) {
      return {
        success: false,
        error: this.extractErrorMessage(error),
      };
    }
  }

  async streamChat(
    message: string,
    sessionId: string,
    onToken: (content: string) => void,
    onDone: () => void,
    onError: (error: string) => void,
    onLoading?: () => void
  ): Promise<void> {
    const maxRetries = 2;
    let retryCount = 0;
    
    while (retryCount <= maxRetries) {
      try {
        await this.attemptStreamChat(message, sessionId, onToken, onDone, onError, onLoading, retryCount, maxRetries);
        return; // Success, exit retry loop
      } catch (error) {
        const errorMsg = this.extractErrorMessage(error);
        const isRetryable = this.isRetryableError(error);
        
        if (retryCount < maxRetries && isRetryable) {
          retryCount++;
          const delay = this.getRetryDelay(retryCount);
          console.log(`[Client Retry] Retrying in ${delay}ms... (attempt ${retryCount + 1}/${maxRetries + 1})`);
          await this.sleep(delay);
          continue;
        }
        
        // Final error after all retries or non-retryable error
        let finalError = errorMsg;
        if (retryCount > 0) {
          finalError += ` (failed after ${retryCount + 1} attempts)`;
        }
        onError(finalError);
        return;
      }
    }
  }
  
  private async attemptStreamChat(
    message: string,
    sessionId: string,
    onToken: (content: string) => void,
    onDone: () => void,
    onError: (error: string) => void,
    onLoading?: () => void,
    retryCount?: number,
    maxRetries?: number
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let streamCompleted = false;

      const complete = () => {
        if (!streamCompleted) {
          streamCompleted = true;
          resolve();
        }
      };

      const fail = (error: string) => {
        if (!streamCompleted) {
          streamCompleted = true;
          reject(new Error(error));
        }
      };

      try {
        this.client.post('/api/chat/stream', {
          message,
          sessionId,
        }, {
          responseType: 'stream',
          timeout: 60000, // 60 seconds timeout
        }).then((response) => {
          const stream = response.data;
          let buffer = '';
          
          stream.on('data', (chunk: Buffer) => {
            const chunkStr = chunk.toString();
            buffer += chunkStr;
            
            // Process complete lines from buffer  
            // Note: SSE data format uses actual \n separators
            const lines = buffer.split('\n');
            // Keep the last line in buffer (might be incomplete)
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                try {
                  const jsonStr = line.slice(6).trim();
                  const data = JSON.parse(jsonStr);

                  switch (data.type) {
                    case 'token':
                      if (data.content) {
                        onToken(data.content);
                      }
                      break;
                    case 'action_start':
                      if (data.message) {
                        onToken(data.message);
                      }
                      break;
                    case 'loading':
                      if (onLoading) {
                        onLoading();
                      }
                      break;
                    case 'done':
                      onDone();
                      complete();
                      return;
                    case 'error':
                      // Server-side errors are not retried by client
                      onError(data.error || 'Unknown streaming error');
                      complete(); // Don't reject, server handled the error
                      return;
                    default:
                      // Ignore unknown message types
                      break;
                  }
                } catch (parseError) {
                  // Ignore parse errors for partial chunks
                }
              }
            }
          });

          stream.on('error', (error: Error) => {
            fail('Connection to server lost');
          });

          stream.on('end', () => {
            onDone();
            complete();
          });
        }).catch((error) => {
          fail(this.extractErrorMessage(error));
        });

      } catch (error) {
        fail(this.extractErrorMessage(error));
      }
    });
  }

  async testConnection(): Promise<{ connected: boolean; authenticated: boolean; error?: string }> {
    try {
      // First test basic connectivity
      const healthResponse = await this.healthCheck();
      if (!healthResponse.success) {
        return {
          connected: false,
          authenticated: false,
          error: 'Cannot connect to server',
        };
      }

      // Then test authentication
      const profileResponse = await this.getUserProfile();
      if (!profileResponse.success) {
        return {
          connected: true,
          authenticated: false,
          error: 'Authentication failed',
        };
      }

      return {
        connected: true,
        authenticated: true,
      };
    } catch (error) {
      return {
        connected: false,
        authenticated: false,
        error: this.extractErrorMessage(error),
      };
    }
  }

  private extractErrorMessage(error: any): string {
    if (error.response?.data?.message) {
      return error.response.data.message;
    }
    if (error.message) {
      return error.message;
    }
    return 'Unknown error occurred';
  }
  
  /**
   * Determine if an error is retryable on client side
   */
  private isRetryableError(error: any): boolean {
    const errorMsg = this.extractErrorMessage(error);
    const lowerMsg = errorMsg.toLowerCase();
    
    // Network/connection errors are retryable
    if (lowerMsg.includes('network') ||
        lowerMsg.includes('connection') ||
        lowerMsg.includes('timeout') ||
        lowerMsg.includes('econnrefused') ||
        lowerMsg.includes('econnreset') ||
        lowerMsg.includes('enotfound') ||
        lowerMsg.includes('socket hang up')) {
      return true;
    }
    
    // HTTP status codes that are retryable
    if (error.response?.status) {
      const status = error.response.status;
      return status >= 500 && status < 600; // 5xx server errors
    }
    
    return false;
  }
  
  /**
   * Get retry delay with exponential backoff
   */
  private getRetryDelay(retryCount: number): number {
    // Exponential backoff: 1s, 2s
    return Math.min(1000 * Math.pow(2, retryCount - 1), 2000);
  }
  
  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  updateConfig(newConfig: Partial<UrBotConfig>): void {
    this.config = { ...this.config, ...newConfig };

    // Update axios instance
    this.client.defaults.baseURL = this.config.serverUrl;
    this.client.defaults.headers['X-URBOT-KEY'] = this.config.urbotKey;
  }
}