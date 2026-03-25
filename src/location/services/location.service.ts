// location.service.ts
import { Injectable, BadRequestException, Logger } from '@nestjs/common';

import {
  CityData,
  CountryData,
  StateData,
} from '../types/location-response.types';
import { CacheService } from '../../cache/cache.service';
import { LocationRepository } from '../repositories/location.repository';
import { CACHE_TTL } from '../../shared/constants/app.constant';

const LOCATION_CACHE_KEYS = {
  ALL_COUNTRIES: 'location:countries:all',
  STATES_BY_COUNTRY: (countryCode: string) => `location:states:${countryCode}`,
  CITIES_BY_STATE: (countryCode: string, stateCode: string) =>
    `location:cities:${countryCode}:${stateCode}`,
};

@Injectable()
export class LocationService {
  private readonly logger = new Logger(LocationService.name);

  constructor(
    private cacheService: CacheService,
    private locationRepository: LocationRepository,
  ) {}

  private sanitizeInput(input: string, maxLength: number = 10): string {
    if (!input || typeof input !== 'string') {
      throw new BadRequestException('Invalid input');
    }

    const sanitized = input.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();

    if (sanitized.length === 0 || sanitized.length > maxLength) {
      throw new BadRequestException(
        `Input must be between 1-${maxLength} characters`,
      );
    }

    return sanitized;
  }

  async getAllCountries(): Promise<CountryData[]> {
    const cacheKey = LOCATION_CACHE_KEYS.ALL_COUNTRIES;
    const cached = await this.cacheService.get<CountryData[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const countries = await this.locationRepository.findAllCountries();

    const result = countries.map((country) => ({
      id: country.isoCode,
      name: country.name,
      flag: country.flag,
    }));

    await this.cacheService.set(cacheKey, result, CACHE_TTL.EXTRA_LONG);

    return result;
  }

  async getStatesByCountry(countryCode: string): Promise<StateData[]> {
    const sanitized = this.sanitizeInput(countryCode, 2);

    if (sanitized.length !== 2) {
      throw new BadRequestException(
        'Country code must be exactly 2 characters',
      );
    }

    const cacheKey = LOCATION_CACHE_KEYS.STATES_BY_COUNTRY(sanitized);
    const cached = await this.cacheService.get<StateData[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const states = await this.locationRepository.findStatesByCountry(sanitized);

    const result = states.map((state) => ({
      id: state.isoCode,
      name: state.name,
      countryCode: state.countryCode,
    }));

    await this.cacheService.set(cacheKey, result, CACHE_TTL.EXTRA_LONG);

    return result;
  }

  async getCitiesByState(
    countryCode: string,
    stateCode: string,
  ): Promise<CityData[]> {
    const sanitizedCountry = this.sanitizeInput(countryCode, 2);
    const sanitizedState = this.sanitizeInput(stateCode, 10);

    if (sanitizedCountry.length !== 2) {
      throw new BadRequestException(
        'Country code must be exactly 2 characters',
      );
    }

    const cacheKey = LOCATION_CACHE_KEYS.CITIES_BY_STATE(
      sanitizedCountry,
      sanitizedState,
    );
    const cached = await this.cacheService.get<CityData[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const cities = await this.locationRepository.findCitiesByState(
      sanitizedCountry,
      sanitizedState,
    );

    const result = cities.map((city) => ({
      id: city.name,
      name: city.name,
    }));

    await this.cacheService.set(cacheKey, result, CACHE_TTL.EXTRA_LONG);

    return result;
  }
}
