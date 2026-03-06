import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { CACHE_TTL } from '../shared/constants/app.constant';

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private redis: Redis;
  private logger = new Logger('CacheService');
  private onConnectHandler: (() => void) | null = null;
  private onErrorHandler: ((error: Error) => void) | null = null;

  constructor(private configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    try {
      const redisHost = this.configService.get<string>(
        'REDIS_HOST',
        'localhost',
      );
      const redisPort = this.configService.get<number>('REDIS_PORT', 6379);
      const redisPassword = this.configService.get<string>('REDIS_PASSWORD');

      this.redis = new Redis({
        host: redisHost,
        port: redisPort,
        password: redisPassword || undefined,
        db: 0,
        retryStrategy: (times: number): number => Math.min(times * 50, 2000),
        maxRetriesPerRequest: null,
      });

      this.onConnectHandler = (): void => {
        this.logger.log(`✅ Redis connected: ${redisHost}:${redisPort}`);
      };

      this.onErrorHandler = (error: Error): void => {
        this.logger.error(`❌ Redis error: ${error.message}`);
      };

      // Register stored handlers
      this.redis.on('connect', this.onConnectHandler);
      this.redis.on('error', this.onErrorHandler);

      await this.redis.ping();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to initialize Redis: ${errorMessage}`);
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      if (this.onConnectHandler) {
        this.redis.removeListener('connect', this.onConnectHandler);
      }
      if (this.onErrorHandler) {
        this.redis.removeListener('error', this.onErrorHandler);
      }
      await this.redis.quit();
      this.logger.log('✅ Redis connection closed gracefully');
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Error during Redis shutdown: ${errorMessage}`);
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await this.redis.get(key);
      return data ? (JSON.parse(data) as T) : null;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(`Cache get error for key ${key}: ${errorMessage}`);
      return null;
    }
  }

  async set<T>(
    key: string,
    value: T,
    ttl: number = CACHE_TTL.LONG,
  ): Promise<void> {
    try {
      await this.redis.setex(key, ttl, JSON.stringify(value));
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(`Cache set error for key ${key}: ${errorMessage}`);
    }
  }

  async del(key: string): Promise<number> {
    try {
      return await this.redis.del(key);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(`Cache delete error for key ${key}: ${errorMessage}`);
      return 0;
    }
  }

  async delPattern(pattern: string): Promise<number> {
    try {
      let cursor = '0';
      let deletedCount = 0;
      const keysToDelete: string[] = [];

      do {
        const result = await this.redis.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          '100',
        );
        const [newCursor, keys] = result as [string, string[]];
        cursor = newCursor;
        if (keys.length > 0) keysToDelete.push(...keys);
      } while (cursor !== '0');

      if (keysToDelete.length > 0) {
        const pipeline = this.redis.pipeline();
        keysToDelete.forEach((key): void => {
          pipeline.del(key);
        });
        await pipeline.exec();
        deletedCount = keysToDelete.length;
      }

      return deletedCount;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(`Cache pattern delete error: ${errorMessage}`);
      return 0;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.redis.exists(key);
      return result === 1;
    } catch {
      return false;
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const result = await this.redis.ping();
      return result === 'PONG';
    } catch {
      return false;
    }
  }

  getClient(): Redis {
    return this.redis;
  }

  async close(): Promise<void> {
    await this.redis.quit();
  }
}
