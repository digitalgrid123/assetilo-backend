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
  private isShuttingDown = false;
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
        retryStrategy: (times: number): number | null => {
          if (this.isShuttingDown) return null;
          if (times > 10) return null;
          return Math.min(times * 50, 2000);
        },
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        lazyConnect: false,
      });

      this.onConnectHandler = (): void => {
        this.logger.log(`Redis connected: ${redisHost}:${redisPort}`);
      };

      this.onErrorHandler = (error: Error): void => {
        if (!this.isShuttingDown) {
          this.logger.error(`❌ Redis error: ${error.message}`);
        }
      };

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
    this.isShuttingDown = true;

    try {
      if (this.onConnectHandler) {
        this.redis.removeListener('connect', this.onConnectHandler);
        this.onConnectHandler = null;
      }
      if (this.onErrorHandler) {
        this.redis.removeListener('error', this.onErrorHandler);
        this.onErrorHandler = null;
      }

      await this.redis.quit();
      this.logger.log('Redis connection closed gracefully');
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Error during Redis shutdown: ${errorMessage}`);
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.isShuttingDown) return null;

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
    if (this.isShuttingDown) return;

    try {
      await this.redis.setex(key, ttl, JSON.stringify(value));
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(`Cache set error for key ${key}: ${errorMessage}`);
    }
  }

  async del(key: string): Promise<number> {
    if (this.isShuttingDown) return 0;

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
    if (this.isShuttingDown) return 0;

    try {
      let cursor = '0';
      let deletedCount = 0;
      let iterations = 0;
      const maxIterations = 1000;

      do {
        if (iterations++ > maxIterations) {
          const errorMsg = `Cache pattern deletion incomplete - exceeded iteration limit for pattern: ${pattern}`;
          this.logger.error(errorMsg);
          throw new Error(errorMsg);
        }

        const result = await this.redis.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          '100',
        );
        const [newCursor, keys] = result as [string, string[]];
        cursor = newCursor;
        if (keys.length > 0) {
          await this.redis.del(...keys);
          deletedCount += keys.length;
        }
      } while (cursor !== '0');

      return deletedCount;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Cache pattern delete failed: ${errorMessage}`);
      return 0;
    }
  }

  async flushAll(): Promise<void> {
    if (this.isShuttingDown) return;

    try {
      await this.redis.flushall();
      this.logger.log('Redis cache flushed (flushall)');
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to flush Redis: ${errorMessage}`);
    }
  }

  async exists(key: string): Promise<boolean> {
    if (this.isShuttingDown) return false;

    try {
      const result = await this.redis.exists(key);
      return result === 1;
    } catch {
      return false;
    }
  }

  async ttl(key: string): Promise<number> {
    if (this.isShuttingDown) return -1;

    try {
      return await this.redis.ttl(key);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(`Cache ttl error for key ${key}: ${errorMessage}`);
      return -1;
    }
  }

  async healthCheck(): Promise<boolean> {
    if (this.isShuttingDown) return false;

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
}
