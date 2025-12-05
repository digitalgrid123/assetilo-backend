import { Injectable } from '@nestjs/common';
import { Country, State, City } from 'country-state-city';

@Injectable()
export class LocationService {
  // Get all countries
  getAllCountries() {
    const countries = Country.getAllCountries();
    return countries.map((country) => ({
      id: country.isoCode,
      name: country.name,
      flag: country.flag,
    }));
  }

  // Get states by country code
  getStatesByCountry(countryCode: string) {
    if (!countryCode || countryCode.length !== 2) {
      throw new Error('Invalid country code');
    }

    const states = State.getStatesOfCountry(countryCode);
    if (!states || states.length === 0) {
      return [];
    }

    return states.map((state) => ({
      id: state.isoCode,
      name: state.name,
      countryCode: state.countryCode,
    }));
  }

  // Get cities by country and state
  getCitiesByState(countryCode: string, stateCode: string) {
    if (!countryCode || !stateCode) {
      throw new Error('Country code and state code are required');
    }

    const cities = City.getCitiesOfState(countryCode, stateCode);
    if (!cities || cities.length === 0) {
      return [];
    }

    return cities.map((city) => ({
      id: city.name,
      name: city.name,
    }));
  }
}
