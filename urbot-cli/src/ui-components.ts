import chalk from 'chalk';
import boxen from 'boxen';
import gradient from 'gradient-string';
import figlet from 'figlet';
import * as cliProgress from 'cli-progress';

export class UIComponents {
  private static readonly PRIMARY_GRADIENT = gradient(['#FF6B6B', '#4ECDC4', '#45B7D1']);
  private static readonly SUCCESS_GRADIENT = gradient(['#96CEB4', '#FFEAA7']);
  private static readonly ERROR_GRADIENT = gradient(['#FD79A8', '#FDCB6E']);
  private static readonly INFO_GRADIENT = gradient(['#74B9FF', '#A29BFE']);

  /**
   * Creates an enhanced animated welcome banner
   */
  static async createWelcomeBanner(version: string = '2.1.2', connected: boolean = false): Promise<string> {
    // Use the simple banner directly to avoid figlet complexity and whitespace issues
    return this.createSimpleWelcomeBanner(version, connected);
  }

  /**
   * Fallback simple banner for compatibility
   */
  private static createSimpleWelcomeBanner(version: string, connected: boolean): string {
    const statusIcon = connected ? '🟢' : '🟡';
    const statusText = connected ? 'Ready & Connected' : 'Starting Up...';
    
    const banner = this.PRIMARY_GRADIENT(`
    ██╗   ██╗██████╗ ██████╗  ██████╗ ████████╗
    ██║   ██║██╔══██╗██╔══██╗██╔═══██╗╚══██╔══╝
    ██║   ██║██████╔╝██████╔╝██║   ██║   ██║   
    ██║   ██║██╔══██╗██╔══██╗██║   ██║   ██║   
    ╚██████╔╝██║  ██║██████╔╝╚██████╔╝   ██║   
     ╚═════╝ ╚═╝  ╚═╝╚═════╝  ╚═════╝    ╚═╝   
    `);

    return boxen(
      `${banner}\n\n${statusIcon} ${statusText} • v${version} • AI Assistant with Jira Integration\n\n` +
      `${chalk.cyan('💡 Quick Start:')} Type your question or ${chalk.yellow('/help')} for commands`,
      {
        padding: 1,
        borderStyle: 'double',
        borderColor: connected ? 'green' : 'yellow',
        textAlignment: 'center',
        backgroundColor: 'black'
      }
    );
  }

  /**
   * Enhanced loading spinner with progress indication
   */
  static createProgressSpinner(message: string = 'Processing...'): {
    start: () => void;
    update: (message: string) => void;
    succeed: (message?: string) => void;
    fail: (message?: string) => void;
    stop: () => void;
  } {
    const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
    let currentFrame = 0;
    let interval: NodeJS.Timeout | null = null;
    let isSpinning = false;

    const spinner = {
      start: () => {
        if (isSpinning) return;
        isSpinning = true;
        
        // Hide cursor
        process.stdout.write('\x1B[?25l');
        
        interval = setInterval(() => {
          process.stdout.write('\r' + ' '.repeat(100) + '\r'); // Clear line
          const frame = this.INFO_GRADIENT(frames[currentFrame]);
          process.stdout.write(`${frame} ${chalk.cyan(message)}`);
          currentFrame = (currentFrame + 1) % frames.length;
        }, 100);
      },

      update: (newMessage: string) => {
        message = newMessage;
      },

      succeed: (successMessage?: string) => {
        spinner.stop();
        process.stdout.write('\r' + ' '.repeat(100) + '\r'); // Clear line
        if (successMessage) {
          console.log(this.SUCCESS_GRADIENT('✨') + ' ' + chalk.green(successMessage));
        }
      },

      fail: (errorMessage?: string) => {
        spinner.stop();
        process.stdout.write('\r' + ' '.repeat(100) + '\r'); // Clear line
        if (errorMessage) {
          console.log(this.ERROR_GRADIENT('❌') + ' ' + chalk.red(errorMessage));
        }
      },

      stop: () => {
        if (interval) {
          clearInterval(interval);
          interval = null;
        }
        isSpinning = false;
        process.stdout.write('\r' + ' '.repeat(100) + '\r'); // Clear line
        // Show cursor
        process.stdout.write('\x1B[?25h');
      }
    };

    return spinner;
  }

  /**
   * Enhanced status display with visual indicators
   */
  static createStatusDisplay(title: string, items: Array<{
    label: string;
    value: string;
    status: 'success' | 'warning' | 'error' | 'info';
    description?: string;
  }>): string {
    const getStatusIcon = (status: string) => {
      switch (status) {
        case 'success': return this.SUCCESS_GRADIENT('✅');
        case 'warning': return chalk.yellow('⚠️');
        case 'error': return this.ERROR_GRADIENT('❌');
        case 'info': default: return this.INFO_GRADIENT('ℹ️');
      }
    };

    const getStatusColor = (status: string) => {
      switch (status) {
        case 'success': return 'green';
        case 'warning': return 'yellow';
        case 'error': return 'red';
        case 'info': default: return 'blue';
      }
    };

    let content = `\n${this.PRIMARY_GRADIENT('📊 ' + title)}\n\n`;
    
    items.forEach(item => {
      const icon = getStatusIcon(item.status);
      const label = chalk.cyan(item.label + ':');
      const value = chalk[getStatusColor(item.status)](item.value);
      
      content += `${icon} ${label.padEnd(20)} ${value}\n`;
      
      if (item.description) {
        content += `   ${chalk.gray('└─ ' + item.description)}\n`;
      }
    });

    return boxen(content, {
      padding: 1,
      borderStyle: 'round',
      borderColor: 'cyan',
      backgroundColor: 'black'
    });
  }

  /**
   * Enhanced command help with categorized sections
   */
  static createHelpDisplay(): string {
    const title = this.PRIMARY_GRADIENT('📚 UrBot Command Reference');
    
    const sections = [
      {
        title: '🎯 Chat Commands',
        commands: [
          { cmd: '/help', desc: 'Show this help message', example: '' },
          { cmd: '/status', desc: 'Show connection status', example: '' },
          { cmd: '/config', desc: 'Display current settings', example: '' },
          { cmd: '/clear', desc: 'Clear conversation history', example: '' },
          { cmd: '/exit', desc: 'Exit the application', example: '' }
        ]
      },
      {
        title: '⚙️ Configuration',
        commands: [
          { cmd: '/model <name>', desc: 'Change AI model', example: 'gemini-2.5-flash' },
          { cmd: '/temp <value>', desc: 'Set temperature (0.0-1.0)', example: '0.7' },
          { cmd: '/server <url>', desc: 'Change API server URL', example: 'http://localhost:30900' },
          { cmd: '/email <address>', desc: 'Set email for Jira integration', example: 'user@company.com' }
        ]
      },
      {
        title: '🎯 Jira Integration',
        commands: [
          { cmd: '/jira', desc: 'Show Jira integration status', example: '' },
          { cmd: 'Natural Language', desc: 'Ask about your tasks', example: '"What tasks do I have today?"' },
          { cmd: 'Analytics Queries', desc: 'Get performance insights', example: '"How\'s my velocity this month?"' },
          { cmd: 'Task Search', desc: 'Find specific tasks', example: '"Show me login-related tasks"' }
        ]
      }
    ];

    let content = `\n${title}\n\n`;
    
    sections.forEach((section, index) => {
      content += `${this.INFO_GRADIENT(section.title)}\n\n`;
      
      section.commands.forEach(command => {
        const cmdText = chalk.yellow(command.cmd.padEnd(20));
        const descText = chalk.white(command.desc);
        const exampleText = command.example ? chalk.gray(` (e.g., ${command.example})`) : '';
        
        content += `  ${cmdText} ${descText}${exampleText}\n`;
      });
      
      if (index < sections.length - 1) {
        content += '\n';
      }
    });

    // Add tips section
    content += `\n${this.SUCCESS_GRADIENT('💡 Pro Tips')}\n\n`;
    content += `  ${chalk.green('•')} Use arrow keys to navigate message history\n`;
    content += `  ${chalk.green('•')} Set your email first to enable Jira features\n`;
    content += `  ${chalk.green('•')} Press Ctrl+C or type /exit to quit\n`;
    content += `  ${chalk.green('•')} Messages stream in real-time for better experience\n`;

    return boxen(content, {
      padding: 1,
      borderStyle: 'round',
      borderColor: 'blue',
      backgroundColor: 'black'
    });
  }

  /**
   * Enhanced error display with suggestions
   */
  static createErrorDisplay(error: string, suggestion?: string, context?: string): string {
    let content = `\n${this.ERROR_GRADIENT('💥 Error Encountered')}\n\n`;
    content += `${chalk.red('Problem:')} ${error}\n`;
    
    if (context) {
      content += `${chalk.yellow('Context:')} ${context}\n`;
    }
    
    if (suggestion) {
      content += `\n${this.SUCCESS_GRADIENT('💡 Suggestion:')}\n${suggestion}`;
    }

    return boxen(content, {
      padding: 1,
      borderStyle: 'round',
      borderColor: 'red',
      backgroundColor: 'black'
    });
  }

  /**
   * Progress bar for operations
   */
  static createProgressBar(total: number): cliProgress.SingleBar {
    return new cliProgress.SingleBar({
      format: this.INFO_GRADIENT('{bar}') + ' | {percentage}% | {value}/{total} | {status}',
      barCompleteChar: '\u2588',
      barIncompleteChar: '\u2591',
      hideCursor: true,
      clearOnComplete: true,
      stopOnComplete: true
    }, cliProgress.Presets.shades_classic);
  }

  /**
   * Animated typing effect for responses
   */
  static async typeMessage(message: string, delay: number = 6): Promise<void> {
    const chars = Array.from(message); // Unicode-safe splitting
    
    for (const char of chars) {
      process.stdout.write(char);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  /**
   * Get terminal dimensions and adjust content accordingly
   */
  static getTerminalInfo(): { width: number; height: number; supportsColor: boolean } {
    return {
      width: process.stdout.columns || 80,
      height: process.stdout.rows || 24,
      supportsColor: chalk.level > 0
    };
  }

  /**
   * Format text to fit terminal width
   */
  static wrapText(text: string, width?: number): string {
    const terminalWidth = width || this.getTerminalInfo().width;
    const maxWidth = Math.min(terminalWidth - 4, 100); // Leave some margin
    
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';
    
    for (const word of words) {
      if (currentLine.length + word.length + 1 <= maxWidth) {
        currentLine += (currentLine ? ' ' : '') + word;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    
    if (currentLine) lines.push(currentLine);
    return lines.join('\n');
  }
}