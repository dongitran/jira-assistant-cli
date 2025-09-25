#!/usr/bin/env node

import { ChatBot } from './chatbot';
import { validateEnvironment } from './config';
import chalk from 'chalk';

async function main(): Promise<void> {
  try {
    const config = validateEnvironment();
    const chatBot = new ChatBot(config);
    await chatBot.start();
  } catch (error) {
    console.error(chalk.red('❌ Error:'), (error as Error).message);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(chalk.red('❌ Unexpected error:'), error);
    process.exit(1);
  });
}