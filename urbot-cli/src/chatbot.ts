import chalk from 'chalk';
import ora, { Ora } from 'ora';
import boxen from 'boxen';
import inquirer from 'inquirer';
import { v4 as uuidv4 } from 'uuid';
import { UrBotApiClient } from './api-client';
import { UrBotConfig, validateModel, validateTemperature, AVAILABLE_MODELS } from './config';
import { UIComponents } from './ui-components';

export class ChatBot {
  private config: UrBotConfig;
  private apiClient: UrBotApiClient;
  private spinner: Ora;
  private sessionId: string;
  private isConnected: boolean = false;
  private isAuthenticated: boolean = false;

  constructor(config: UrBotConfig) {
    this.config = config;
    this.apiClient = new UrBotApiClient(config);
    this.spinner = ora();
    this.sessionId = uuidv4();
  }

  private async chatLoop(): Promise<void> {
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        const { message } = await inquirer.prompt([
          {
            type: 'input',
            name: 'message',
            message: chalk.cyan('You:'),
            validate: (input: string) => {
              // Check if stdin is closed (pipe EOF)
              if (!process.stdin.readable) {
                process.exit(0);
              }
              return input.trim() !== '' || 'Please enter a message or command';
            },
          }
        ]);

        const trimmedMessage = message.trim();
        
        // Exit if empty message and stdin is not TTY (pipe mode)
        if (!trimmedMessage && !process.stdin.isTTY) {
          break;
        }

        if (trimmedMessage.startsWith('/')) {
          const shouldExit = await this.handleCommand(trimmedMessage);
          if (shouldExit) break;
        } else {
          await this.handleMessage(trimmedMessage);
          
          // Exit gracefully after processing pipe input
          if (!process.stdin.isTTY) {
            console.log(chalk.gray('\n(Pipe input processed, exiting...)'));
            break;
          }
        }
      } catch (error) {
        if ((error as { isTtyError?: boolean }).isTtyError) {
          console.log(chalk.red('❌ UrBot requires an interactive terminal'));
          break;
        }
        console.log(chalk.red('❌ An error occurred:'), (error as Error).message);
        break;
      }
    }
  }

  private async handleCommand(command: string): Promise<boolean> {
    const [cmd, ...args] = command.slice(1).split(' ');

    switch (cmd.toLowerCase()) {
      case 'help':
        this.showHelp();
        return false;

      case 'config':
        await this.showConfig();
        return false;

      case 'clear':
        await this.clearHistory();
        return false;

      case 'model':
        await this.changeModel(args.join(' '));
        return false;

      case 'temp':
      case 'temperature':
        await this.changeTemperature(args[0]);
        return false;

      case 'server':
        await this.changeServer(args.join(' '));
        return false;

      case 'email':
        await this.changeEmail(args.join(' '));
        return false;

      case 'jira':
        await this.showJiraStatus();
        return false;

      case 'status':
        await this.showConnectionStatus();
        return false;

      case 'exit':
      case 'quit':
        console.log(chalk.yellow('👋 Goodbye!'));
        return true;

      default:
        console.log(chalk.red(`❌ Unknown command: ${cmd}`));
        console.log(chalk.gray('Type /help to see available commands'));
        return false;
    }
  }

  private async handleMessage(message: string): Promise<void> {
    if (!this.isConnected || !this.isAuthenticated) {
      console.log(chalk.red('❌ Not connected to UrBot API. Please check your connection.'));
      return;
    }

    this.spinner.start(chalk.gray('UrBot is thinking...'));

    try {
      let responseText = '';
      let tokenCount = 0;
      let jsonBuffer = '';
      let isJsonMode = false;
      let jsonParsed = false;
      let loadingSpinner: { isSpinning: boolean; stop: () => void } | null = null;
      
      // Smooth rendering queue system
      let charQueue: string[] = [];
      let renderInterval: NodeJS.Timeout | null = null;
      let isRendering = false;
      
      // Handle process signals for graceful shutdown
      const handleShutdown = () => {
        if (renderInterval) {
          clearInterval(renderInterval);
          renderInterval = null;
        }
        isRendering = false;
      };
      
      process.once('SIGTERM', handleShutdown);
      process.once('SIGINT', handleShutdown);
      process.once('SIGPIPE', handleShutdown);
      
      const startSmoothRendering = () => {
        if (isRendering || renderInterval) return;
        
        isRendering = true;
        
        // Hide cursor during smooth rendering to prevent inquirer interference
        process.stdout.write('\x1b[?25l');
        
        renderInterval = setInterval(() => {
          if (charQueue.length > 0) {
            const char = charQueue.shift()!;
            try {
              process.stdout.write(char);
            } catch (error: any) {
              // Handle EPIPE errors gracefully (broken pipe)
              if (error.code === 'EPIPE') {
                stopSmoothRendering();
                return;
              }
              throw error;
            }
          } else {
            // Queue is empty, pause rendering but keep interval active
            // console.log('[DEBUG] Queue empty, waiting for more characters...');
          }
        }, 6); // 6ms between characters for even faster smooth effect
      };
      
      const stopSmoothRendering = () => {
        if (renderInterval) {
          clearInterval(renderInterval);
          renderInterval = null;
        }
        isRendering = false;
        
        // Flush any remaining characters immediately
        while (charQueue.length > 0) {
          process.stdout.write(charQueue.shift()!);
        }
        
        // Show cursor back for inquirer
        process.stdout.write('\x1b[?25h');
      };
      
      const waitForQueueToFinish = (callback: () => void) => {
        // Check if queue is empty, if not, wait for it to finish naturally
        if (charQueue.length === 0) {
          // Queue is already empty, stop rendering and call callback
          if (renderInterval) {
            clearInterval(renderInterval);
            renderInterval = null;
          }
          isRendering = false;
          
              // Add delay to ensure inquirer is completely ready
              setTimeout(() => {
                // Show cursor back for inquirer
                process.stdout.write('\x1b[?25h');
                // Additional delay to ensure inquirer prompt is ready
                setTimeout(callback, 150);
              }, 100); // 100ms delay even for empty queue
        } else {
          // Queue has content, let smooth rendering continue until empty
          const checkQueue = setInterval(() => {
            if (charQueue.length === 0) {
              clearInterval(checkQueue);
              // Now stop rendering gracefully
              if (renderInterval) {
                clearInterval(renderInterval);
                renderInterval = null;
              }
              isRendering = false;
              
              // Add delay to ensure rendering is completely finished
              setTimeout(() => {
                // Show cursor back for inquirer
                process.stdout.write('\x1b[?25h');
                // Additional delay to ensure inquirer prompt is ready
                setTimeout(callback, 150);
              }, 100); // 100ms delay after queue empty
            }
          }, 50); // Check every 50ms
        }
      };
      
      const addToQueue = (text: string) => {
        // Unicode-safe character splitting using Array.from()
        const chars = Array.from(text);
        
        // Add each character to queue
        for (const char of chars) {
          charQueue.push(char);
        }
        
        // Start rendering if not already active
        if (!isRendering) {
          startSmoothRendering();
        }
      };

      // Wrap streaming in Promise to ensure proper completion
      await new Promise<void>((resolve, reject) => {
        this.apiClient.streamChat(
          message,
          this.sessionId,
          // onToken
          (content: string) => {
            tokenCount++;
            
            if (!responseText) {
              this.spinner.stop();
              process.stdout.write(chalk.green('UrBot: '));
            }
            responseText += content;
            
            // Stop loading spinner if it's running
            if (loadingSpinner && loadingSpinner.isSpinning) {
              loadingSpinner.stop();
              loadingSpinner = null;
            }
            
            // Detect if we're receiving JSON response (starts with { or continues JSON)
            if ((tokenCount === 1 && content.trim().startsWith('{')) || isJsonMode) {
              if (!isJsonMode) {
                isJsonMode = true;
                jsonBuffer = content;
              } else {
                jsonBuffer += content;
              }
              
              // Try to parse accumulated JSON buffer
              try {
                const jsonResponse = JSON.parse(jsonBuffer);
                
                // Valid JSON found - extract message and display it
                if (jsonResponse && jsonResponse.message) {
                  addToQueue(jsonResponse.message);
                  isJsonMode = false;
                  jsonParsed = true;
                }
                // If JSON is valid but no message, treat as normal response
                else {
                  addToQueue(jsonBuffer);
                  isJsonMode = false;
                  jsonParsed = true;
                }
                return; // Don't process this token further
              } catch (parseError) {
                // JSON is incomplete, continue accumulating
                // Don't display anything yet - just return and wait for more tokens
                return;
              }
            }
            
            // Normal token streaming with smooth character-by-character rendering
            addToQueue(content);
          },
          // onDone
          () => {
            if (loadingSpinner && loadingSpinner.isSpinning) {
              loadingSpinner.stop();
            }
            
            // Wait for smooth rendering to finish naturally instead of flushing
            waitForQueueToFinish(() => {
              process.stdout.write('\n'); // New line after response (using stdout directly)
              
              // Flush stdin to prevent pipe EOF from causing empty prompts
              setTimeout(() => {
                if (process.stdin.readable && process.stdin.readableLength > 0) {
                  process.stdin.read();
                }
                resolve(); // Complete the promise
              }, 50);
            });
          },
          // onError
          (error: string) => {
            this.spinner.stop();
            if (loadingSpinner && loadingSpinner.isSpinning) {
              loadingSpinner.stop();
            }
            
            // Stop smooth rendering on error
            stopSmoothRendering();
            
            // Enhanced error messages with specific handling
            let errorMessage = error;
            let suggestion = '';
            
            if (error.includes('503') || error.includes('overloaded')) {
              errorMessage = 'Gemini AI service is temporarily overloaded';
              suggestion = '\n💡 Try again in a few minutes or switch to a different model with /model gemini-1.5-pro';
            } else if (error.includes('401') || error.includes('authentication')) {
              errorMessage = 'Authentication failed';
              suggestion = '\n💡 Check your URBOT_KEY or API credentials';
            } else if (error.includes('timeout')) {
              errorMessage = 'Request timed out';
              suggestion = '\n💡 The server is taking too long to respond. Try again.';
            } else if (error.includes('Connection') || error.includes('network')) {
              errorMessage = 'Network connection failed';
              suggestion = '\n💡 Check your internet connection or server status';
            } else if (error.includes('rate limit')) {
              errorMessage = 'Rate limit exceeded';
              suggestion = '\n💡 Please wait a few minutes before making more requests';
            }
            
            console.log(chalk.red('❌ Error:'), errorMessage + suggestion);
            reject(new Error(error));
          },
          // onLoading
          () => {
            // Wait for any ongoing smooth rendering to pause before showing spinner
            const showLoadingSpinner = () => {
              // Only show spinner if no smooth rendering is active or queue is empty
              if (!isRendering || charQueue.length === 0) {
                // Add newline for visual separation
                process.stdout.write('\n');
                
                // Create animated spinner on new line
                const spinnerFrames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
                let frameIndex = 0;
                
                // Initial spinner display
                process.stdout.write(chalk.gray(spinnerFrames[frameIndex] + ' Fetching your Jira tasks...'));
                
                const spinnerInterval = setInterval(() => {
                  // Don't update spinner if smooth rendering is active
                  if (isRendering && charQueue.length > 0) {
                    return;
                  }
                  
                  frameIndex = (frameIndex + 1) % spinnerFrames.length;
                  // Move cursor to beginning of line and rewrite
                  process.stdout.write('\r' + chalk.gray(spinnerFrames[frameIndex] + ' Fetching your Jira tasks...'));
                }, 100); // Slower refresh to avoid conflicts
                
                // Store interval for cleanup
                loadingSpinner = { 
                  isSpinning: true,
                  stop: () => {
                    if (spinnerInterval) {
                      clearInterval(spinnerInterval);
                      // Clear the loading line
                      process.stdout.write('\r' + ' '.repeat(50) + '\r');
                    }
                  }
                };
              } else {
                // Retry after smooth rendering queue is processed
                setTimeout(showLoadingSpinner, 100);
              }
            };
            
            // Start loading spinner with delay
            setTimeout(showLoadingSpinner, 200);
          }
        ).catch(reject);
      });
    } catch (error) {
      this.spinner.stop();
      
      // Enhanced error messages for catch block
      const errorMsg = (error as Error).message;
      let displayMessage = errorMsg;
      let suggestion = '';
      
      if (errorMsg.includes('503') || errorMsg.includes('overloaded')) {
        displayMessage = 'Gemini AI service is temporarily overloaded';
        suggestion = '\n💡 Try again in a few minutes or switch models: /model gemini-1.5-pro';
      } else if (errorMsg.includes('ECONNREFUSED')) {
        displayMessage = 'Cannot connect to UrBot API server';
        suggestion = '\n💡 Make sure the UrBot API server is running on ' + this.config.serverUrl;
      } else if (errorMsg.includes('timeout')) {
        displayMessage = 'Request timed out';
        suggestion = '\n💡 Server is taking too long to respond. Please try again.';
      }
      
      console.log(chalk.red('❌ Error:'), displayMessage + suggestion);
    }
  }

  private showHelp(): void {
    console.log(UIComponents.createHelpDisplay());
  }

  private async showConfig(): Promise<void> {
    try {
      const profile = await this.apiClient.getUserProfile();
      
      const statusItems = [
        {
          label: 'Server',
          value: this.config.serverUrl,
          status: 'info' as const
        },
        {
          label: 'Connection',
          value: this.isConnected && this.isAuthenticated ? 'Connected & Authenticated' : 'Not Connected',
          status: this.isConnected && this.isAuthenticated ? 'success' as const : 'error' as const
        },
        {
          label: 'URBOT_KEY',
          value: this.config.urbotKey.slice(0, 8) + '***',
          status: 'info' as const
        }
      ];

      if (profile.success && profile.data) {
        statusItems.push(
          {
            label: 'AI Model',
            value: profile.data.settings.model,
            status: 'success' as const
          } as any,
          {
            label: 'Temperature',
            value: profile.data.settings.temperature.toString(),
            status: 'info' as const
          } as any
        );
      } else {
        statusItems.push({
          label: 'Server Settings',
          value: 'Failed to fetch',
          status: 'error' as const
        } as any);
      }

      console.log(UIComponents.createStatusDisplay('Configuration', statusItems));
    } catch (error) {
      console.log(UIComponents.createErrorDisplay(
        'Failed to fetch configuration',
        'Check your connection and try again',
        (error as Error).message
      ));
    }
  }

  private async clearHistory(): Promise<void> {
    try {
      this.spinner.start('Clearing conversation history...');
      const result = await this.apiClient.clearChatHistory(this.sessionId);
      this.spinner.stop();

      if (result.success) {
        console.log(chalk.yellow('🧹 Conversation history cleared!'));
      } else {
        console.log(chalk.red('❌ Failed to clear history:'), result.error);
      }
    } catch (error) {
      this.spinner.stop();
      console.log(chalk.red('❌ Error clearing history:'), (error as Error).message);
    }
  }

  private async changeModel(modelName: string): Promise<void> {
    if (!modelName) {
      console.log(chalk.red('❌ Please specify a model name.'));
      console.log(chalk.gray(`Available models: ${AVAILABLE_MODELS.join(', ')}`));
      return;
    }

    if (!validateModel(modelName)) {
      console.log(chalk.red(`❌ Invalid model: ${modelName}`));
      console.log(chalk.gray(`Available models: ${AVAILABLE_MODELS.join(', ')}`));
      return;
    }

    try {
      this.spinner.start(`Switching to ${modelName}...`);
      const result = await this.apiClient.updateModel(modelName);
      this.spinner.stop();

      if (result.success) {
        console.log(chalk.green(`✅ Model changed to: ${modelName}`));
      } else {
        console.log(chalk.red('❌ Failed to change model:'), result.error);
      }
    } catch (error) {
      this.spinner.stop();
      console.log(chalk.red('❌ Failed to change model:'), (error as Error).message);
    }
  }

  private async changeTemperature(tempStr: string): Promise<void> {
    if (!tempStr) {
      console.log(chalk.red('❌ Please specify a temperature value (0.0-1.0).'));
      return;
    }

    const temperature = parseFloat(tempStr);

    if (isNaN(temperature)) {
      console.log(chalk.red('❌ Temperature must be a number.'));
      return;
    }

    if (!validateTemperature(temperature)) {
      console.log(chalk.red('❌ Temperature must be between 0.0 and 1.0.'));
      return;
    }

    try {
      this.spinner.start(`Setting temperature to ${temperature}...`);
      const result = await this.apiClient.updateTemperature(temperature);
      this.spinner.stop();

      if (result.success) {
        console.log(chalk.green(`✅ Temperature set to: ${temperature}`));
      } else {
        console.log(chalk.red('❌ Failed to change temperature:'), result.error);
      }
    } catch (error) {
      this.spinner.stop();
      console.log(chalk.red('❌ Failed to change temperature:'), (error as Error).message);
    }
  }

  private async changeServer(serverUrl: string): Promise<void> {
    if (!serverUrl) {
      console.log(chalk.red('❌ Please specify a server URL.'));
      console.log(chalk.gray('Example: /server http://localhost:3000'));
      return;
    }

    // Basic URL validation
    try {
      new URL(serverUrl);
    } catch {
      console.log(chalk.red('❌ Invalid URL format.'));
      return;
    }

    this.config.serverUrl = serverUrl;
    this.apiClient.updateConfig({ serverUrl });

    console.log(chalk.green(`✅ Server URL updated to: ${serverUrl}`));
    console.log(chalk.gray('Testing new connection...'));

    await this.testConnection();
  }

  private async changeEmail(email: string): Promise<void> {
    if (!email) {
      console.log(chalk.red('❌ Please specify an email address.'));
      console.log(chalk.gray('Example: /email dong.tt@urbox.vn'));
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      console.log(chalk.red('❌ Invalid email format.'));
      return;
    }

    try {
      this.spinner.start(`Setting email to ${email}...`);
      const result = await this.apiClient.updateEmail(email);
      this.spinner.stop();

      if (result.success) {
        console.log(chalk.green(`✅ ${result.message}`));
        if (result.data?.jiraEnabled) {
          console.log(chalk.blue('🎯 Jira integration is now available!'));
          console.log(chalk.gray('Try asking: "What tasks do I have today?"'));
        }
      } else {
        console.log(chalk.red('❌ Failed to update email:'), result.error);
      }
    } catch (error) {
      this.spinner.stop();
      console.log(chalk.red('❌ Failed to update email:'), (error as Error).message);
    }
  }

  private async showJiraStatus(): Promise<void> {
    try {
      this.spinner.start('Checking Jira integration status...');
      const result = await this.apiClient.getJiraStatus();
      this.spinner.stop();

      if (result.success && result.data) {
        const status = result.data;
        let statusText = `
${chalk.yellow('🎯 Jira Integration Status:')}

`;
        
        // Email status
        statusText += `${chalk.cyan('Email:')} ${status.hasEmail ? chalk.green(status.email) : chalk.red('Not set')}
`;
        
        // Service status
        statusText += `${chalk.cyan('Jira Service:')} ${status.jiraServiceHealthy ? chalk.green('✅ Online') : chalk.red('❌ Offline')}
`;
        
        // Authentication status
        statusText += `${chalk.cyan('Authentication:')} ${status.jiraAccessValid ? chalk.green('✅ Authenticated') : chalk.red('❌ Not authenticated')}
`;
        
        // Overall status
        const statusColor = status.status === 'READY' ? 'green' : 
                           status.status === 'EMAIL_REQUIRED' ? 'yellow' : 'red';
        statusText += `${chalk.cyan('Status:')} ${chalk[statusColor](status.status)}
`;
        
        statusText += `\n${chalk.gray(status.message)}`;
        
        // Show OAuth URL if needed
        if (status.oauthUrl) {
          statusText += `\n\n${chalk.yellow('Setup Required:')}
${chalk.blue(status.oauthUrl)}`;
        }
        
        // Show tips
        if (status.status === 'READY') {
          statusText += `\n\n${chalk.yellow('💡 Try asking:')}
- "What tasks do I have today?"
- "Show me my todo list"
- "How's my performance this month?"`;
        } else if (status.status === 'EMAIL_REQUIRED') {
          statusText += `\n\n${chalk.yellow('💡 Next step:')}
Set your email: ${chalk.cyan('/email your@email.com')}`;
        }

        console.log(
          boxen(statusText, {
            padding: 1,
            borderColor: statusColor,
            borderStyle: 'round',
          })
        );
      } else {
        console.log(chalk.red('❌ Failed to check Jira status:'), result.error);
      }
    } catch (error) {
      this.spinner.stop();
      console.log(chalk.red('❌ Failed to check Jira status:'), (error as Error).message);
    }
  }

  private async showConnectionStatus(): Promise<void> {
    this.spinner.start('Checking connection...');
    const status = await this.apiClient.testConnection();
    this.spinner.stop();

    let statusText = `
${chalk.yellow('🔌 Connection Status:')}

${chalk.cyan('Server:')} ${this.config.serverUrl}
${chalk.cyan('Connected:')} ${status.connected ? chalk.green('✅ Yes') : chalk.red('❌ No')}
${chalk.cyan('Authenticated:')} ${status.authenticated ? chalk.green('✅ Yes') : chalk.red('❌ No')}
${chalk.cyan('URBOT_KEY:')} ${this.config.urbotKey.slice(0, 8)}***
`;

    if (status.error) {
      statusText += `\\n${chalk.cyan('Error:')} ${chalk.red(status.error)}`;
    }

    console.log(
      boxen(statusText, {
        padding: 1,
        borderColor: status.connected && status.authenticated ? 'green' : 'red',
        borderStyle: 'round',
      })
    );
  }

  private async testConnection(): Promise<void> {
    this.spinner.start('Testing connection...');
    const status = await this.apiClient.testConnection();
    this.spinner.stop();

    this.isConnected = status.connected;
    this.isAuthenticated = status.authenticated;

    if (status.connected && status.authenticated) {
      console.log(chalk.green('✅ Successfully connected to UrBot API'));
    } else {
      console.log(chalk.red('❌ Connection failed:'), status.error);
      if (!status.connected) {
        console.log(chalk.gray('💡 Make sure the API server is running and accessible'));
      } else if (!status.authenticated) {
        console.log(chalk.gray('💡 Check your URBOT_KEY environment variable'));
      }
    }
  }

  private async showWelcome(): Promise<void> {
    try {
      const banner = await UIComponents.createWelcomeBanner('2.1.2', this.isConnected && this.isAuthenticated);
      console.log(banner);
      console.log('');
    } catch (error) {
      // Fallback to simple welcome if enhanced banner fails
      const welcomeText = `
🤖 UrBot v2.1.2 - AI Assistant with Jira Integration

Type ${chalk.cyan('/help')} for commands, ${chalk.cyan('/exit')} to quit
`;

      console.log(
        boxen(welcomeText, {
          padding: 1,
          borderColor: this.isConnected && this.isAuthenticated ? 'green' : 'yellow',
          borderStyle: 'double',
          textAlignment: 'center',
        })
      );
      console.log('');
    }
  }

  async start(): Promise<void> {
    try {
      this.spinner.start('Connecting to UrBot API...');
      await this.testConnection();
      this.spinner.stop();

      await this.showWelcome();

      if (!this.isConnected || !this.isAuthenticated) {
        console.log(chalk.yellow('⚠️  Warning: Not connected to API. Some features may not work.'));
        console.log(chalk.gray('You can still use local commands like /help, /config, /server'));
      } else {
        console.log(chalk.green('✅ Ready to chat!'));
      }

      console.log('');
      await this.chatLoop();
    } catch (error) {
      this.spinner.stop();
      throw error;
    }
  }
}