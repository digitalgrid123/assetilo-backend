import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { join } from 'path';

// Existing modules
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

// NEW: Chat Module
import { ChatModule } from './chat/chat.module';

@Module({
  imports: [
    // Global configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Database
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '3306', 10),
      username: process.env.DB_USERNAME || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_DATABASE || 'asset_management',
      autoLoadEntities: true,
      synchronize: true, // Only for development - set to false in production
    }),

    // Schedule/Cron (for agent jobs)
    ScheduleModule.forRoot(),

    // Rate limiting (optional but recommended)
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 1 minute
        limit: 100, // 100 requests per minute
      },
    ]),

    // Static files
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'uploads'),
      serveRoot: '/uploads',
    }),

    // Existing modules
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
    InsightModule, // This now includes agent services
    SeedModule,
    BackupModule,

    // NEW: Chat Module (AI conversational interface)
    ChatModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
