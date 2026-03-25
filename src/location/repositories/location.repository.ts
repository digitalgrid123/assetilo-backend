// location.repository.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Country, State, City } from '../entities/location.entity';

@Injectable()
export class LocationRepository {
  constructor(
    @InjectRepository(Country)
    private countryRepo: Repository<Country>,
    @InjectRepository(State)
    private stateRepo: Repository<State>,
    @InjectRepository(City)
    private cityRepo: Repository<City>,
  ) {}

  async findAllCountries(): Promise<Country[]> {
    return this.countryRepo.find({ order: { name: 'ASC' } });
  }

  async findCountryByIsoCode(isoCode: string): Promise<Country | null> {
    return this.countryRepo.findOne({ where: { isoCode } });
  }

  async createCountry(
    isoCode: string,
    name: string,
    flag: string,
  ): Promise<Country> {
    const country = this.countryRepo.create({ isoCode, name, flag });
    return this.countryRepo.save(country);
  }

  async upsertCountries(
    countries: Array<{ isoCode: string; name: string; flag: string }>,
  ): Promise<void> {
    await this.countryRepo.upsert(countries, ['isoCode']);
  }

  async findStatesByCountry(countryCode: string): Promise<State[]> {
    return this.stateRepo.find({
      where: { countryCode },
      order: { name: 'ASC' },
    });
  }

  async findStateByCode(
    countryCode: string,
    isoCode: string,
  ): Promise<State | null> {
    return this.stateRepo.findOne({ where: { countryCode, isoCode } });
  }

  async upsertStates(
    states: Array<{ isoCode: string; name: string; countryCode: string }>,
  ): Promise<void> {
    await this.stateRepo.upsert(states, ['countryCode', 'isoCode']);
  }

  async findCitiesByState(
    countryCode: string,
    stateCode: string,
  ): Promise<City[]> {
    return this.cityRepo.find({
      where: { countryCode, stateCode },
      order: { name: 'ASC' },
      take: 1000,
    });
  }

  async upsertCities(
    cities: Array<{ name: string; countryCode: string; stateCode: string }>,
  ): Promise<void> {
    await this.cityRepo.upsert(cities, ['countryCode', 'stateCode', 'name']);
  }

  async getCountryCount(): Promise<number> {
    return this.countryRepo.count();
  }

  async getStateCount(): Promise<number> {
    return this.stateRepo.count();
  }

  async getCityCount(): Promise<number> {
    return this.cityRepo.count();
  }
}
