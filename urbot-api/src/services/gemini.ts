import { GoogleGenerativeAI, GenerativeModel, ChatSession } from '@google/generative-ai';
import { ChatMessage, GeminiModel, StreamResponse } from '../types';

export class GeminiService {
  private genAI: GoogleGenerativeAI;
  private models: Map<string, GenerativeModel> = new Map();

  constructor(apiKey: string) {
    this.genAI = new GoogleGenerativeAI(apiKey);
  }

  private getModel(modelName: GeminiModel, temperature: number): GenerativeModel {
    const modelKey = `${modelName}-${temperature}`;

    if (!this.models.has(modelKey)) {
      const model = this.genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          temperature,
        },
      });
      this.models.set(modelKey, model);
    }

    return this.models.get(modelKey)!;
  }

  async* streamChat(
    messages: ChatMessage[],
    model: GeminiModel,
    temperature: number
  ): AsyncGenerator<StreamResponse> {
    const maxRetries = 2;
    let retryCount = 0;
    
    while (retryCount <= maxRetries) {
      try {
        const genModel = this.getModel(model, temperature);

        // Convert our message format to Gemini format
        const history = messages.slice(0, -1).map(msg => ({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        }));

        const chat: ChatSession = genModel.startChat({ history });
        const lastMessage = messages[messages.length - 1];

        if (lastMessage.role !== 'user') {
          throw new Error('Last message must be from user');
        }

        // Stream the response
        const result = await chat.sendMessageStream(lastMessage.content);

        for await (const chunk of result.stream) {
          const chunkText = chunk.text();
          if (chunkText) {
            yield {
              type: 'token',
              content: chunkText,
            };
          }
        }

        yield {
          type: 'done',
        };
        
        return; // Success, exit retry loop

      } catch (error) {
        console.error(`Gemini streaming error (attempt ${retryCount + 1}/${maxRetries + 1}):`, error);
        
        const isRetryableError = this.isRetryableError(error);
        
        if (retryCount < maxRetries && isRetryableError) {
          retryCount++;
          const delay = this.getRetryDelay(retryCount);
          console.log(`Retrying in ${delay}ms... (attempt ${retryCount + 1}/${maxRetries + 1})`);
          await this.sleep(delay);
          continue;
        }

        // Final error after all retries or non-retryable error
        let errorMessage = 'Failed to get response from Gemini AI';

        if (error instanceof Error) {
          const errorStr = error.message;

          if (errorStr.includes('API_KEY_INVALID')) {
            errorMessage = 'Invalid Gemini API key';
          } else if (errorStr.includes('QUOTA_EXCEEDED')) {
            errorMessage = 'Gemini API quota exceeded';
          } else if (errorStr.includes('RATE_LIMIT_EXCEEDED')) {
            errorMessage = 'Rate limit exceeded, please try again later';
          } else if (errorStr.includes('BLOCKED')) {
            errorMessage = 'Message blocked by safety filters';
          } else if (errorStr.includes('not found')) {
            errorMessage = `Model ${model} not available`;
          } else if (errorStr.includes('overloaded') || errorStr.includes('503')) {
            errorMessage = 'Gemini service is temporarily overloaded';
          } else if (errorStr.includes('timeout') || errorStr.includes('TIMEOUT')) {
            errorMessage = 'Request timed out';
          }
          
          // Add retry info to error message
          if (retryCount > 0) {
            errorMessage += ` (failed after ${retryCount + 1} attempts)`;
          }
        }

        yield {
          type: 'error',
          error: errorMessage,
        };
        
        return; // Exit after yielding error
      }
    }
  }

  async getChatResponse(
    messages: ChatMessage[],
    model: GeminiModel,
    temperature: number
  ): Promise<string> {
    const maxRetries = 2;
    let retryCount = 0;
    
    while (retryCount <= maxRetries) {
      try {
        const genModel = this.getModel(model, temperature);

        const history = messages.slice(0, -1).map(msg => ({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        }));

        const chat: ChatSession = genModel.startChat({ history });
        const lastMessage = messages[messages.length - 1];

        if (lastMessage.role !== 'user') {
          throw new Error('Last message must be from user');
        }

        const result = await chat.sendMessage(lastMessage.content);
        const response = await result.response;
        return response.text();

      } catch (error) {
        console.error(`Gemini error (attempt ${retryCount + 1}/${maxRetries + 1}):`, error);
        
        const isRetryable = this.isRetryableError(error);
        
        if (retryCount < maxRetries && isRetryable) {
          retryCount++;
          const delay = this.getRetryDelay(retryCount);
          console.log(`Retrying in ${delay}ms... (attempt ${retryCount + 1}/${maxRetries + 1})`);
          await this.sleep(delay);
          continue;
        }
        
        // Final error - re-throw with retry info
        if (error instanceof Error && retryCount > 0) {
          error.message += ` (failed after ${retryCount + 1} attempts)`;
        }
        throw error;
      }
    }
    
    throw new Error('Unexpected error: retry loop completed without return or throw');
  }

  validateModel(model: string): model is GeminiModel {
    return ['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-1.0-pro'].includes(model);
  }
  
  /**
   * Determine if an error is retryable
   */
  private isRetryableError(error: any): boolean {
    if (!(error instanceof Error)) return false;
    
    const errorStr = error.message.toLowerCase();
    
    // Retryable errors
    if (errorStr.includes('503') ||
        errorStr.includes('overloaded') ||
        errorStr.includes('timeout') ||
        errorStr.includes('temporarily unavailable') ||
        errorStr.includes('server error') ||
        errorStr.includes('service unavailable') ||
        errorStr.includes('network') ||
        errorStr.includes('connection')) {
      return true;
    }
    
    // Non-retryable errors
    if (errorStr.includes('api_key_invalid') ||
        errorStr.includes('quota_exceeded') ||
        errorStr.includes('blocked') ||
        errorStr.includes('not found') ||
        errorStr.includes('401') ||
        errorStr.includes('403') ||
        errorStr.includes('404')) {
      return false;
    }
    
    // Default: retry for unknown errors (could be transient)
    return true;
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
}
