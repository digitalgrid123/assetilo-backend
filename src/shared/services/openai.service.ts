import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

/**
 * Shared OpenAI Service
 * ─────────────────────
 * Singleton service managing the OpenAI client.
 * Prevents multiple instances from being created (memory leak fix).
 *
 * IMPROVEMENTS:
 * 1. Single shared instance across all services
 * 2. Token usage tracking capability
 * 3. Proper error handling and logging
 * 4. Configuration centralized
 */
@Injectable()
export class OpenAIService {
  private readonly logger = new Logger(OpenAIService.name);
  private client: OpenAI;
  private totalTokensUsed = 0;

  constructor(private configService: ConfigService) {
    this.initializeClient();
  }

  private initializeClient(): void {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }

    this.client = new OpenAI({ apiKey });
    this.logger.log('OpenAI client initialized');
  }

  /**
   * Get the shared OpenAI client instance
   */
  getClient(): OpenAI {
    return this.client;
  }

  /**
   * Track token usage across all operations
   * @param tokens Number of tokens used
   */
  trackTokenUsage(tokens: number): void {
    this.totalTokensUsed += tokens;
    // Log every 10,000 tokens for monitoring
    if (this.totalTokensUsed % 10000 < tokens) {
      this.logger.log(`Total tokens used: ${this.totalTokensUsed}`);
    }
  }

  /**
   * Get cumulative token usage since service start
   */
  getTotalTokensUsed(): number {
    return this.totalTokensUsed;
  }

  /**
   * Reset token counter (useful for analytics snapshots)
   */
  resetTokenCounter(): number {
    const snapshot = this.totalTokensUsed;
    this.totalTokensUsed = 0;
    return snapshot;
  }
}
