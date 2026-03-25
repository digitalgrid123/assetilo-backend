import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class OpenAIService implements OnModuleDestroy {
  private readonly logger = new Logger(OpenAIService.name);
  private client: OpenAI;
  private totalTokensUsed = 0;
  private isShuttingDown = false;
  private readonly enabled: boolean;

  constructor(private configService: ConfigService) {
    this.enabled = !!this.configService.get<string>('OPENAI_API_KEY');
    if (this.enabled) {
      this.initializeClient();
    } else {
      this.logger.warn('OPENAI_API_KEY not set - AI features disabled');
    }
  }

  private initializeClient(): void {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }

    this.client = new OpenAI({ apiKey });
    this.logger.log('OpenAI client initialized');
  }

  onModuleDestroy(): void {
    this.isShuttingDown = true;
    this.logger.log(
      `Total tokens used before shutdown: ${this.totalTokensUsed}`,
    );
  }

  getClient(): OpenAI {
    if (!this.enabled) {
      throw new Error('OpenAI is not configured - set OPENAI_API_KEY');
    }
    if (this.isShuttingDown) {
      throw new Error('OpenAI service is shutting down');
    }
    return this.client;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  trackTokenUsage(tokens: number): void {
    this.totalTokensUsed += tokens;

    if (this.totalTokensUsed % 10000 < tokens) {
      this.logger.log(`Total tokens used: ${this.totalTokensUsed}`);
    }
  }

  getTotalTokensUsed(): number {
    return this.totalTokensUsed;
  }

  resetTokenCounter(): number {
    const snapshot = this.totalTokensUsed;
    this.totalTokensUsed = 0;
    this.logger.log(`Token counter reset. Previous total: ${snapshot}`);
    return snapshot;
  }
}
