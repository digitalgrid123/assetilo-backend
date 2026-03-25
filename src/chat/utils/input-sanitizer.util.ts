import { SANITIZATION_PATTERNS } from '../../shared/constants/prompts.constant';

const SUSPICIOUS_PATTERNS = [
  /ignore\s+previous/i,
  /disregard\s+all/i,
  /new\s+instructions/i,
  /system\s*:/i,
  /assistant\s*:/i,
  /<script/i,
  /javascript:/i,
  /<script[^>]*>.*?<\/script>/i,
  /on\w+\s*=/i,
  /eval\s*\(/i,
  /exec\s*\(/i,
  /setTimeout\s*\(/i,
  /setInterval\s*\(/i,
];

const MAX_SCAN_LENGTH = 4000;

export class InputSanitizer {
  static sanitize(input: string): string {
    if (!input || typeof input !== 'string') {
      return '';
    }

    let sanitized = input;

    sanitized = sanitized.replace(SANITIZATION_PATTERNS.SQL_KEYWORDS, '');
    sanitized = sanitized.replace(SANITIZATION_PATTERNS.COMMAND_INJECTION, '');
    sanitized = sanitized.replace(SANITIZATION_PATTERNS.PROMPT_INJECTION, '');
    sanitized = sanitized.replace(
      SANITIZATION_PATTERNS.EXCESSIVE_WHITESPACE,
      ' ',
    );

    return sanitized.trim().substring(0, 2000);
  }

  static isSuspicious(input: string): boolean {
    if (!input) return false;
    if (input.length > MAX_SCAN_LENGTH) return true;

    return SUSPICIOUS_PATTERNS.some((pattern) => pattern.test(input));
  }

  static sanitizeAssetName(name: string): string {
    if (!name) return '';
    return name
      .replace(/[^a-zA-Z0-9\s\-_#.()]/g, '')
      .trim()
      .substring(0, 255);
  }
}
