// location.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { CacheModule } from '../cache/cache.module';
import { City, Country, State } from './entities/location.entity';
import { LocationController } from './controllers/location.controller';
import { LocationService } from './services/location.service';
import { LocationRepository } from './repositories/location.repository';
import { LocationSyncService } from './services/location-sync.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Country, State, City]),
    ScheduleModule.forRoot(),
    CacheModule,
  ],
  controllers: [LocationController],
  providers: [LocationService, LocationRepository, LocationSyncService],
  exports: [LocationService],
})
export class LocationModule {}
