// location.controller.ts
import {
  Controller,
  Get,
  Query,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { LocationService } from '../services/location.service';

@Controller('location')
@UseGuards(JwtAuthGuard)
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  @Get('countries')
  getCountries() {
    return this.locationService.getAllCountries();
  }

  @Get('states')
  async getStates(@Query('countryCode') countryCode: string) {
    if (!countryCode) {
      throw new BadRequestException('countryCode query parameter is required');
    }
    try {
      return await this.locationService.getStatesByCountry(countryCode);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new BadRequestException(message);
    }
  }

  @Get('cities')
  async getCities(
    @Query('countryCode') countryCode: string,
    @Query('stateCode') stateCode: string,
  ) {
    if (!countryCode || !stateCode) {
      throw new BadRequestException(
        'Both countryCode and stateCode query parameters are required',
      );
    }
    try {
      return await this.locationService.getCitiesByState(
        countryCode,
        stateCode,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new BadRequestException(message);
    }
  }
}
