import { CLASSIFICATION_KEYWORDS } from '../../shared/constants/prompts.constant';

export enum QuestionType {
  WRITE_INTENT = 'write_intent',
  DEFINITION = 'definition',
  AGGREGATE = 'aggregate',
  SPECIFIC_ASSET = 'specific_asset',
  COMPARISON = 'comparison',
  TREND = 'trend',
  UNKNOWN = 'unknown',
}

export class QuestionClassifier {
  /**
   * Classify the question type to determine appropriate handling
   */
  static classify(question: string): QuestionType {
    const lowerQuestion = question.toLowerCase();

    // Check for write intents (should be blocked)
    if (
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.WRITE_INTENT)
    ) {
      return QuestionType.WRITE_INTENT;
    }

    // Check for definition questions
    if (
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.DEFINITION)
    ) {
      return QuestionType.DEFINITION;
    }

    // Check for aggregate queries
    if (
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.AGGREGATE)
    ) {
      return QuestionType.AGGREGATE;
    }

    // Check for comparison queries
    if (
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.COMPARISON)
    ) {
      return QuestionType.COMPARISON;
    }

    // Check for trend queries
    if (this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.TREND)) {
      return QuestionType.TREND;
    }

    // Default to specific asset query
    return QuestionType.SPECIFIC_ASSET;
  }

  /**
   * Extract potential asset name from question
   */
  static extractAssetName(question: string): string | null {
    const patterns = [
      /asset\s+([a-zA-Z0-9\-_]+)/i,
      /for\s+([a-zA-Z0-9\-_]+)/i,
      /about\s+([a-zA-Z0-9\-_]+)/i,
      /"([^"]+)"/,
      /'([^']+)'/,
    ];

    for (const pattern of patterns) {
      const match = question.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    // Try to find standalone capitalized words (potential asset names)
    const words = question.split(/\s+/);
    for (const word of words) {
      if (word.length > 2 && /^[A-Z]/.test(word)) {
        return word;
      }
    }

    return null;
  }

  /**
   * Check if question contains specific keywords
   */
  private static containsKeywords(text: string, keywords: string[]): boolean {
    return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
  }

  /**
   * Determine if question requires database lookup
   */
  static requiresDatabaseLookup(type: QuestionType): boolean {
    return [
      QuestionType.SPECIFIC_ASSET,
      QuestionType.AGGREGATE,
      QuestionType.COMPARISON,
      QuestionType.TREND,
    ].includes(type);
  }
}
