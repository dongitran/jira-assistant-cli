import { Request, Response } from 'express';
import { AuthenticatedRequest, ChatMessage } from '../types';
import { User, Conversation } from '../models';
import { GeminiService } from '../services/gemini';
import JiraService from '../services/JiraService';
import JiraPromptService, { ChatResponseWithActions } from '../services/JiraPromptService';

const geminiService = new GeminiService(process.env.GEMINI_API_KEY!);
const jiraService = new JiraService();

export const streamChat = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const { message, sessionId } = req.body;

  try {
    // Set up SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control',
    });

    // Get user and their settings
    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: 'User not found' })}\n\n`);
      res.end();
      return;
    }

    // Find or create conversation
    let conversation = await Conversation.findOne({
      userId: user._id,
      sessionId,
      isActive: true,
    });

    if (!conversation) {
      conversation = new Conversation({
        userId: user._id,
        sessionId,
        messages: [],
        modelName: user.settings.model,
        temperature: user.settings.temperature,
      });
    }

    // Add user message to conversation
    const userMessage: ChatMessage = {
      role: 'user',
      content: message,
      timestamp: new Date(),
    };

    conversation.messages.push(userMessage);

    // Prepare messages for Gemini (include conversation history)
    const messages = conversation.messages.slice(-10); // Keep last 10 messages for context
    
    // Prepare system prompt with Jira integration
    const systemPrompt = JiraPromptService.getSystemPrompt(user.email);
    
    // Add system prompt as first message if not already present
    const messagesWithSystem = [
      {
        role: 'system' as const,
        content: systemPrompt,
        timestamp: new Date(),
      },
      ...messages,
    ];

    // Stream response from Gemini
    let assistantResponse = '';
    let tokenCount = 0;

    try {
      for await (const chunk of geminiService.streamChat(
        messagesWithSystem,
        user.settings.model as any,
        user.settings.temperature
      )) {
        if (chunk.type === 'token' && chunk.content) {
          tokenCount++;
          assistantResponse += chunk.content;
          
          // Send token to client
          res.write(`data: ${JSON.stringify(chunk)}\n\n`);
        } else if (chunk.type === 'error') {
          res.write(`data: ${JSON.stringify(chunk)}\n\n`);
          res.end();
          return;
        } else if (chunk.type === 'done') {
          // Check if response contains Jira actions
          const parsedResponse = JiraPromptService.parseResponseForActions(assistantResponse);
          
          if (parsedResponse && parsedResponse.actions && user.email) {
            // Send loading indicator before executing actions
            res.write(`data: ${JSON.stringify({ type: 'loading' })}\n\n`);
            
            // Execute Jira actions
            try {
              const actionResults = await jiraService.executeMultipleJiraActions(parsedResponse.actions, user.email);
              
              // Prepare context with action results for final response
              const actionContext = actionResults.map(result => {
                if (result.success) {
                  return `Action: ${result.action.endpoint}\nResult: ${JSON.stringify(result.data, null, 2)}`;
                } else {
                  return `Action: ${result.action.endpoint}\nError: ${result.error}`;
                }
              }).join('\n\n');
              
              // Get final response from AI with action results
              const finalPrompt = `
Based on the Jira API results below, provide a natural language response to the user:

${actionContext}

IMPORTANT: Respond in natural language only, no JSON format. Summarize the results conversationally.`;
              
              
              const finalMessages = [
                ...messagesWithSystem,
                {
                  role: 'assistant' as const,
                  content: parsedResponse.message,
                  timestamp: new Date(),
                },
                {
                  role: 'user' as const,
                  content: finalPrompt,
                  timestamp: new Date(),
                },
              ];
              
              let finalResponse = '';
              let finalTokenCount = 0;
              
              // Stream final response
              for await (const finalChunk of geminiService.streamChat(
                finalMessages,
                user.settings.model as any,
                user.settings.temperature
              )) {
                if (finalChunk.type === 'token' && finalChunk.content) {
                  finalTokenCount++;
                  finalResponse += finalChunk.content;
                  res.write(`data: ${JSON.stringify(finalChunk)}\n\n`);
                } else if (finalChunk.type === 'error') {
                  res.write(`data: ${JSON.stringify(finalChunk)}\n\n`);
                  break;
                } else if (finalChunk.type === 'done') {
                  // Save complete conversation including action results
                  const assistantMessage: ChatMessage = {
                    role: 'assistant',
                    content: finalResponse,
                    timestamp: new Date(),
                  };
                  
                  conversation.messages.push(assistantMessage);
                  await conversation.save();
                  
                  res.write(`data: ${JSON.stringify(finalChunk)}\n\n`);
                  res.end();
                  return;
                }
              }
            } catch (actionError) {
              res.write(`data: ${JSON.stringify({
                type: 'token',
                content: `\n\nI encountered an error while fetching your Jira data: ${actionError instanceof Error ? actionError.message : 'Unknown error'}. Please try again.`
              })}\n\n`);
              
              // Save conversation and end
              const assistantMessage: ChatMessage = {
                role: 'assistant',
                content: assistantResponse + `\n\nError: ${actionError instanceof Error ? actionError.message : 'Unknown error'}`,
                timestamp: new Date(),
              };
              
              conversation.messages.push(assistantMessage);
              await conversation.save();
              
              res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
              res.end();
              return;
            }
          } else {
            // Regular response without actions
            const assistantMessage: ChatMessage = {
              role: 'assistant',
              content: assistantResponse,
              timestamp: new Date(),
            };

            conversation.messages.push(assistantMessage);
            await conversation.save();

            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            res.end();
            return;
          }
        }
      }
    } catch (streamError) {
      res.write(`data: ${JSON.stringify({
        type: 'error',
        error: 'Failed to get response from AI'
      })}\n\n`);
      res.end();
      return;
    }

    // Save conversation if we get here without completing normally
    await conversation.save();

  } catch (error) {

    if (!res.headersSent) {
      res.status(500).json({
        error: 'CHAT_ERROR',
        message: 'Internal server error during chat.',
      });
    } else {
      res.write(`data: ${JSON.stringify({
        type: 'error',
        error: 'Internal server error'
      })}\n\n`);
      res.end();
    }
  }
};

export const getChatHistory = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const { sessionId } = req.params;

  try {
    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
      return;
    }

    const conversation = await Conversation.findOne({
      userId: user._id,
      sessionId,
      isActive: true,
    });

    if (!conversation) {
      res.json({
        sessionId,
        messages: [],
        model: user.settings.model,
        temperature: user.settings.temperature,
      });
      return;
    }

    res.json({
      sessionId: conversation.sessionId,
      messages: conversation.messages,
      model: conversation.modelName,
      temperature: conversation.temperature,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    });
  } catch (error) {
    res.status(500).json({
      error: 'HISTORY_ERROR',
      message: 'Failed to retrieve chat history.',
    });
  }
};

export const clearChatHistory = async (req: Request, res: Response): Promise<void> => {
  const authReq = req as AuthenticatedRequest;
  const { sessionId } = req.params;

  try {
    const user = await User.findById(authReq.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
      return;
    }

    const conversation = await Conversation.findOne({
      userId: user._id,
      sessionId,
      isActive: true,
    });

    if (conversation) {
      await conversation.clearMessages();
    }

    res.json({
      success: true,
      message: 'Chat history cleared.',
    });
  } catch (error) {
    res.status(500).json({
      error: 'CLEAR_ERROR',
      message: 'Failed to clear chat history.',
    });
  }
};