import { SANITIZATION_PATTERNS } from '../../shared/constants/prompts.constant';

export class InputSanitizer {
  /**
   * Sanitize user input to prevent prompt injection and security issues
   */
  static sanitize(input: string): string {
    if (!input || typeof input !== 'string') {
      return '';
    }

    let sanitized = input;

    // Remove SQL keywords
    sanitized = sanitized.replace(SANITIZATION_PATTERNS.SQL_KEYWORDS, '');

    // Remove command injection patterns
    sanitized = sanitized.replace(SANITIZATION_PATTERNS.COMMAND_INJECTION, '');

    // Remove prompt injection attempts
    sanitized = sanitized.replace(SANITIZATION_PATTERNS.PROMPT_INJECTION, '');

    // Normalize whitespace
    sanitized = sanitized.replace(
      SANITIZATION_PATTERNS.EXCESSIVE_WHITESPACE,
      ' ',
    );

    // Trim and limit length
    sanitized = sanitized.trim().substring(0, 2000);

    return sanitized;
  }

  /**
   * Check if input contains suspicious patterns
   */
  static isSuspicious(input: string): boolean {
    if (!input) return false;

    const suspiciousPatterns = [
      /ignore\s+previous/i,
      /disregard\s+all/i,
      /new\s+instructions/i,
      /system\s*:/i,
      /assistant\s*:/i,
      /<script>/i,
      /javascript:/i,
      /(<script[^>]*>.*?<\/script>)/gi,
      /(javascript:)/gi,
      /(on\w+\s*=)/gi,
    ];

    return suspiciousPatterns.some((pattern) => pattern.test(input));
  }

  /**
   * Sanitize and validate asset name for lookup
   */
  static sanitizeAssetName(name: string): string {
    if (!name) return '';

    // Remove special characters but keep alphanumeric, spaces, hyphens, underscores
    return name
      .replace(/[^a-zA-Z0-9\s\-_]/g, '')
      .trim()
      .substring(0, 255);
  }
}
