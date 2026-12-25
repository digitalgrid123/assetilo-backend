import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ScheduleModule } from '@nestjs/schedule';
import { buildDbSsl } from './database/db-ssl';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { join } from 'path';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { EmailModule } from './email/email.module';
import { UploadModule } from './upload/upload.module';
import { OrganizationModule } from './organization/organization.module';
import { LocationModule } from './location/location.module';
import { GlobalAttributesModule } from './global-attributes/global-attributes.module';
import { AssetModule } from './asset/asset.module';
import { DepartmentModule } from './departments/department.module';
import { PeopleModule } from './people/people.module';
import { CacheModule } from './cache/cache.module';
import { InsightModule } from './insight/insight.module';
import { SeedModule } from './seed/seed.module';
import { BackupModule } from './backup/backup.module';
import { ChatModule } from './chat/chat.module';
import { HealthModule } from './health/health.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import configuration from './config/configuration';
import { validationSchema } from './config/validation';
import { LoggerMiddleware } from './shared/middleware/logger.middleware';
import { CsrfMiddleware } from './shared/middleware/csrf.middleware';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import 'winston-daily-rotate-file';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      cache: true,
      load: [configuration],
      validationSchema,
    }),

    WinstonModule.forRoot({
      level: 'debug',
      transports: [
        new winston.transports.Console({
          level: 'debug',
          format: winston.format.combine(
            winston.format.timestamp(),
            winston.format.printf(
              ({ timestamp, level, message, context, trace }) => {
                return `${timestamp as string} [${context as string}] ${level}: ${message as string}${trace ? `\n${trace as string}` : ''}`;
              },
            ),
            winston.format.colorize({ all: true }),
          ),
        }),

        new winston.transports.DailyRotateFile({
          dirname: 'logs',
          filename: 'error-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          level: 'error',
          maxSize: '20m',
          maxFiles: '30d',
          format: winston.format.combine(
            winston.format.timestamp(),
            winston.format.json(),
          ),
        }),
      ],
    }),

    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '3306', 10),
      username: process.env.DB_USERNAME || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_DATABASE || 'asset_management',
      autoLoadEntities: true,
      // DB_SYNCHRONIZE=true lets a brand-new database (e.g. a fresh free-tier
      // MySQL) create its tables on first start; leave it unset otherwise.
      synchronize:
        process.env.NODE_ENV === 'development' ||
        process.env.DB_SYNCHRONIZE === 'true',
      ssl: buildDbSsl(),
      migrationsRun: process.env.NODE_ENV === 'production', // Auto-run migrations in production
      logging:
        process.env.NODE_ENV === 'development' ? ['error', 'warn'] : false,
      poolSize: parseInt(process.env.DB_POOL_SIZE || '10', 10),
      connectTimeout: 60000,
      extra: {
        connectionLimit: parseInt(process.env.DB_POOL_SIZE || '10', 10),
      },
    }),

    ScheduleModule.forRoot(),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),

    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'uploads'),
      serveRoot: '/uploads',
      serveStaticOptions: {
        maxAge: '1d',
        etag: true,
        lastModified: true,
      },
    }),

    AuthModule,
    EmailModule,
    UploadModule,
    OrganizationModule,
    LocationModule,
    GlobalAttributesModule,
    AssetModule,
    DepartmentModule,
    PeopleModule,
    CacheModule,
    InsightModule,
    SeedModule,
    BackupModule,
    ChatModule,
    HealthModule,
    MaintenanceModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware, CsrfMiddleware).forRoutes('*');
  }
}
