import { Controller, Get, Query, BadRequestException } from '@nestjs/common';
import { LocationService } from './location.service';

@Controller('location')
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  // GET /api/location/countries
  @Get('countries')
  getCountries() {
    return this.locationService.getAllCountries();
  }

  // GET /api/location/states?countryCode=US
  @Get('states')
  getStates(@Query('countryCode') countryCode: string) {
    if (!countryCode) {
      throw new BadRequestException('countryCode query parameter is required');
    }

    try {
      return this.locationService.getStatesByCountry(countryCode);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new BadRequestException(message);
    }
  }

  // GET /api/location/cities?countryCode=US&stateCode=CA
  @Get('cities')
  getCities(
    @Query('countryCode') countryCode: string,
    @Query('stateCode') stateCode: string,
  ) {
    if (!countryCode || !stateCode) {
      throw new BadRequestException(
        'Both countryCode and stateCode query parameters are required',
      );
    }

    try {
      return this.locationService.getCitiesByState(countryCode, stateCode);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new BadRequestException(message);
    }
  }
}
