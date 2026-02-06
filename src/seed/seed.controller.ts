import { Controller, Post, Body } from '@nestjs/common';
import { SeedService } from './seed.service';
import { SeedDemoDto } from './dto/seed-demo.dto';
import { Public } from '../auth/decorators/public.decorator'; // ✅ Import

@Controller('seed')
export class SeedController {
  constructor(private readonly seedService: SeedService) {}

  @Public() // ✅ Add this
  @Post('demo-data')
  async seedDemoData(@Body() dto: SeedDemoDto) {
    return await this.seedService.seedDemoData(dto.email);
  }
}
