export interface UrBotConfig {
  urbotKey: string;
  serverUrl: string;
  model: string;
  temperature: number;
}

export const DEFAULT_CONFIG: Omit<UrBotConfig, 'urbotKey'> = {
  serverUrl: 'http://localhost:30900',
  model: 'gemini-2.5-flash',
  temperature: 0.7,
};

export const AVAILABLE_MODELS = [
  'gemini-2.5-flash',
  'gemini-1.5-pro',
  'gemini-1.5-flash',
  'gemini-1.0-pro',
];

export function validateEnvironment(): UrBotConfig {
  const urbotKey = process.env.URBOT_KEY;

  if (!urbotKey || urbotKey.trim().length === 0) {
    throw new Error(
      'Missing URBOT_KEY! Please set the URBOT_KEY environment variable.\n' +
      'Example: export URBOT_KEY="your-unique-urbot-key-here"'
    );
  }

  if (urbotKey.trim().length < 8) {
    throw new Error(
      'URBOT_KEY must be at least 8 characters long.\n' +
      'Example: export URBOT_KEY="my-secure-key-123"'
    );
  }

  const serverUrl = process.env.URBOT_SERVER_URL || DEFAULT_CONFIG.serverUrl;

  return {
    urbotKey: urbotKey.trim(),
    serverUrl: serverUrl.trim(),
    model: DEFAULT_CONFIG.model,
    temperature: DEFAULT_CONFIG.temperature,
  };
}

export function validateModel(model: string): boolean {
  return AVAILABLE_MODELS.includes(model);
}

export function validateTemperature(temperature: number): boolean {
  return temperature >= 0.0 && temperature <= 1.0;
}