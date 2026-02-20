import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServeStaticModule } from '@nestjs/serve-static';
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

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '3306', 10),
      username: process.env.DB_USERNAME || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_DATABASE || 'asset_management',
      autoLoadEntities: true,
      synchronize: true, // Only for development
    }),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'uploads'),
      serveRoot: '/uploads',
    }),
    InsightModule,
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
    SeedModule,
    BackupModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
