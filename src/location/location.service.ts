import { Injectable } from '@nestjs/common';
import { Country, State, City } from 'country-state-city';
import { CacheService } from '../cache/cache.service';
import { CACHE_TTL } from '../shared/constants/app.constant';
import {
  CityData,
  CountryData,
  StateData,
} from './types/location-response.types';

const LOCATION_CACHE_KEYS = {
  ALL_COUNTRIES: 'location:countries:all',
  STATES_BY_COUNTRY: (countryCode: string) => `location:states:${countryCode}`,
  CITIES_BY_STATE: (countryCode: string, stateCode: string) =>
    `location:cities:${countryCode}:${stateCode}`,
};

@Injectable()
export class LocationService {
  constructor(private cacheService: CacheService) {}

  // Get all countries
  async getAllCountries(): Promise<CountryData[]> {
    const cacheKey = LOCATION_CACHE_KEYS.ALL_COUNTRIES;
    const cached = await this.cacheService.get<CountryData[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const countries = Country.getAllCountries();
    const result = countries.map((country) => ({
      id: country.isoCode,
      name: country.name,
      flag: country.flag,
    }));

    await this.cacheService.set(cacheKey, result, CACHE_TTL.EXTRA_LONG);

    return result;
  }

  // Get states by country code
  async getStatesByCountry(countryCode: string): Promise<StateData[]> {
    if (!countryCode || countryCode.length !== 2) {
      throw new Error('Invalid country code');
    }

    const cacheKey = LOCATION_CACHE_KEYS.STATES_BY_COUNTRY(countryCode);
    const cached = await this.cacheService.get<StateData[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const states = State.getStatesOfCountry(countryCode);
    if (!states || states.length === 0) {
      await this.cacheService.set(cacheKey, [], CACHE_TTL.EXTRA_LONG);
      return [];
    }

    const result = states.map((state) => ({
      id: state.isoCode,
      name: state.name,
      countryCode: state.countryCode,
    }));

    await this.cacheService.set(cacheKey, result, CACHE_TTL.EXTRA_LONG);

    return result;
  }

  // Get cities by country and state
  async getCitiesByState(
    countryCode: string,
    stateCode: string,
  ): Promise<CityData[]> {
    if (!countryCode || !stateCode) {
      throw new Error('Country code and state code are required');
    }

    const cacheKey = LOCATION_CACHE_KEYS.CITIES_BY_STATE(
      countryCode,
      stateCode,
    );
    const cached = await this.cacheService.get<CityData[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const cities = City.getCitiesOfState(countryCode, stateCode);
    if (!cities || cities.length === 0) {
      await this.cacheService.set(cacheKey, [], CACHE_TTL.EXTRA_LONG);
      return [];
    }

    const result = cities.map((city) => ({
      id: city.name,
      name: city.name,
    }));

    await this.cacheService.set(cacheKey, result, CACHE_TTL.EXTRA_LONG);

    return result;
  }
}
