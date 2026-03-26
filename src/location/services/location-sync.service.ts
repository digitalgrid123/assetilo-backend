// location-sync.service.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Country, State, City } from 'country-state-city';
import { LocationRepository } from '../repositories/location.repository';

@Injectable()
export class LocationSyncService implements OnModuleInit {
  private readonly logger = new Logger(LocationSyncService.name);
  private isSyncing = false;

  constructor(private locationRepository: LocationRepository) {}

  async onModuleInit() {
    try {
      await this.performInitialSync();
    } catch (error) {
      this.logger.error(
        `Failed to perform initial location sync: ${(error as Error).message}`,
      );
      // In production, we don't want to block the entire application bootstrap if location sync fails
      // (e.g. if tables are not yet created).
      if (process.env.NODE_ENV === 'production') {
        this.logger.warn(
          'Location sync failed but application will continue. Please ensure database migrations have been run.',
        );
      } else {
        throw error;
      }
    }
  }

  private async performInitialSync() {
    const countryCount = await this.locationRepository.getCountryCount();

    if (countryCount === 0) {
      this.logger.log('Database is empty. Performing initial sync...');
      await this.syncAllData();
    } else {
      this.logger.log(
        `Database already contains ${countryCount} countries. Skipping initial sync.`,
      );
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async scheduledSync() {
    this.logger.log('Starting scheduled location data sync');
    await this.syncAllData();
  }

  async syncAllData() {
    if (this.isSyncing) {
      this.logger.warn('Sync already in progress. Skipping.');
      return;
    }

    this.isSyncing = true;
    const startTime = Date.now();

    try {
      await this.syncCountries();
      await this.syncStates();
      await this.syncCities();

      const duration = Date.now() - startTime;
      this.logger.log(`Location sync completed in ${duration}ms`);
    } catch (error) {
      this.logger.error('Failed to sync location data', error);
      throw error;
    } finally {
      this.isSyncing = false;
    }
  }

  private async syncCountries() {
    const countries = Country.getAllCountries();

    const countryData = countries.map((country) => ({
      isoCode: country.isoCode,
      name: country.name,
      flag: country.flag,
    }));

    await this.locationRepository.upsertCountries(countryData);
    this.logger.log(`Synced ${countries.length} countries`);
  }

  private async syncStates() {
    const countries = Country.getAllCountries();
    let totalStates = 0;

    for (const country of countries) {
      const states = State.getStatesOfCountry(country.isoCode);

      if (states && states.length > 0) {
        const stateData = states.map((state) => ({
          isoCode: state.isoCode,
          name: state.name,
          countryCode: state.countryCode,
        }));

        await this.locationRepository.upsertStates(stateData);
        totalStates += states.length;
      }
    }

    this.logger.log(`Synced ${totalStates} states`);
  }

  private async syncCities() {
    const countries = Country.getAllCountries();
    let totalCities = 0;

    for (const country of countries) {
      const states = State.getStatesOfCountry(country.isoCode);

      if (!states || states.length === 0) continue;

      for (const state of states) {
        const cities = City.getCitiesOfState(country.isoCode, state.isoCode);

        if (cities && cities.length > 0) {
          const cityData = cities.slice(0, 1000).map((city) => ({
            name: city.name,
            countryCode: country.isoCode,
            stateCode: state.isoCode,
          }));

          await this.locationRepository.upsertCities(cityData);
          totalCities += cityData.length;
        }
      }
    }

    this.logger.log(`Synced ${totalCities} cities`);
  }
}
