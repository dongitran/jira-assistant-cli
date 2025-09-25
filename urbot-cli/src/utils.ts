import chalk from 'chalk';

export function formatError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

export function isValidApiKey(apiKey: string): boolean {
  return typeof apiKey === 'string' && apiKey.trim().length > 0;
}

export function sanitizeInput(input: string): string {
  return input.trim().replace(/\r?\n/g, ' ');
}

export function logError(message: string, error?: unknown): void {
  console.error(chalk.red('❌ Error:'), message);
  if (error && process.env.NODE_ENV === 'development') {
    console.error(chalk.gray('Debug info:'), error);
  }
}

export function logWarning(message: string): void {
  console.warn(chalk.yellow('⚠️ Warning:'), message);
}

export function logSuccess(message: string): void {
  console.log(chalk.green('✅'), message);
}

export function logInfo(message: string): void {
  console.log(chalk.blue('ℹ️'), message);
}