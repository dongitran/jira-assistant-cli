import { validateEnvironment, validateModel, validateTemperature, AVAILABLE_MODELS } from '../config';

describe('Config', () => {
  describe('validateEnvironment', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      jest.resetModules();
      process.env = { ...originalEnv };
    });

    afterAll(() => {
      process.env = originalEnv;
    });

    it('should return valid config when URBOT_KEY is set', () => {
      process.env.URBOT_KEY = 'test-key-123';

      const config = validateEnvironment();

      expect(config.urbotKey).toBe('test-key-123');
      expect(config.serverUrl).toBe('http://localhost:30900');
      expect(config.model).toBe('gemini-2.5-flash');
      expect(config.temperature).toBe(0.7);
    });

    it('should throw error when URBOT_KEY is missing', () => {
      delete process.env.URBOT_KEY;

      expect(() => validateEnvironment()).toThrow('Missing URBOT_KEY!');
    });

    it('should throw error when URBOT_KEY is empty', () => {
      process.env.URBOT_KEY = '';

      expect(() => validateEnvironment()).toThrow('Missing URBOT_KEY!');
    });

    it('should throw error when URBOT_KEY is too short', () => {
      process.env.URBOT_KEY = '123';

      expect(() => validateEnvironment()).toThrow('URBOT_KEY must be at least 8 characters long');
    });

    it('should trim whitespace from URBOT_KEY', () => {
      process.env.URBOT_KEY = '  test-key-123  ';

      const config = validateEnvironment();

      expect(config.urbotKey).toBe('test-key-123');
    });

    it('should use custom server URL when URBOT_SERVER_URL is set', () => {
      process.env.URBOT_KEY = 'test-key-123';
      process.env.URBOT_SERVER_URL = 'http://api.example.com:8080';

      const config = validateEnvironment();

      expect(config.serverUrl).toBe('http://api.example.com:8080');
    });
  });

  describe('validateModel', () => {
    it('should return true for valid models', () => {
      AVAILABLE_MODELS.forEach(model => {
        expect(validateModel(model)).toBe(true);
      });
    });

    it('should return false for invalid models', () => {
      expect(validateModel('invalid-model')).toBe(false);
      expect(validateModel('')).toBe(false);
    });
  });

  describe('validateTemperature', () => {
    it('should return true for valid temperatures', () => {
      expect(validateTemperature(0.0)).toBe(true);
      expect(validateTemperature(0.5)).toBe(true);
      expect(validateTemperature(1.0)).toBe(true);
    });

    it('should return false for invalid temperatures', () => {
      expect(validateTemperature(-0.1)).toBe(false);
      expect(validateTemperature(1.1)).toBe(false);
      expect(validateTemperature(NaN)).toBe(false);
    });
  });
});