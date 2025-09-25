import { formatError, isValidApiKey, sanitizeInput } from '../utils';

describe('Utils', () => {
  describe('formatError', () => {
    it('should format Error objects', () => {
      const error = new Error('Test error');
      expect(formatError(error)).toBe('Test error');
    });

    it('should format non-Error objects', () => {
      expect(formatError('String error')).toBe('String error');
      expect(formatError(123)).toBe('123');
      expect(formatError(null)).toBe('null');
    });
  });

  describe('isValidApiKey', () => {
    it('should return true for valid API keys', () => {
      expect(isValidApiKey('valid-api-key')).toBe(true);
      expect(isValidApiKey('AIzaSyAbc123')).toBe(true);
    });

    it('should return false for invalid API keys', () => {
      expect(isValidApiKey('')).toBe(false);
      expect(isValidApiKey('   ')).toBe(false);
      expect(isValidApiKey(null as unknown as string)).toBe(false);
      expect(isValidApiKey(undefined as unknown as string)).toBe(false);
    });
  });

  describe('sanitizeInput', () => {
    it('should trim whitespace', () => {
      expect(sanitizeInput('  hello  ')).toBe('hello');
    });

    it('should replace newlines with spaces', () => {
      expect(sanitizeInput('line1\nline2')).toBe('line1 line2');
      expect(sanitizeInput('line1\r\nline2')).toBe('line1 line2');
    });

    it('should handle empty strings', () => {
      expect(sanitizeInput('')).toBe('');
      expect(sanitizeInput('   ')).toBe('');
    });
  });
});