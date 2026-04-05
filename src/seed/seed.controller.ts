import {
  Controller,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
  ForbiddenException,
  Logger,
  HttpCode,
  HttpStatus,
  NotImplementedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SeedService } from './seed.service';
import { SeedDemoDto } from './dto/seed-demo.dto';

interface AuthenticatedRequest extends Request {
  user: {
    id: number;
    email: string;
    organizationSlug?: string | null;
  };
}

@Controller('seed')
export class SeedController {
  private readonly logger = new Logger(SeedController.name);

  constructor(
    private readonly seedService: SeedService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Check if seeding is allowed.
   * Both NODE_ENV and ENABLE_SEED_ENDPOINTS must permit seeding.
   */
  private checkSeedingAllowed(): void {
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'production');
    const seedingEnabled = this.configService.get<string>(
      'ENABLE_SEED_ENDPOINTS',
      'false',
    );

    const isFlagEnabled = seedingEnabled.toLowerCase() === 'true';

    if (!isFlagEnabled) {
      this.logger.warn(
        `❌ Seed endpoint access denied. ENV: ${nodeEnv}, Flag: ${seedingEnabled}`,
      );
      throw new ForbiddenException(
        'Seed endpoints are disabled in this environment. Set ENABLE_SEED_ENDPOINTS=true to enable.',
      );
    }

    // Warn if enabled in production
    const allowedEnvironments = ['development', 'dev', 'test', 'staging'];
    const isDevEnv = allowedEnvironments.includes(nodeEnv.toLowerCase());

    if (!isDevEnv) {
      this.logger.warn(
        `⚠️ SEED ENDPOINT ACCESSED IN PRODUCTION (${nodeEnv}). ENABLE_SEED_ENDPOINTS is true.`,
      );
    } else {
      this.logger.warn(
        `⚠️ Seed endpoint accessed. ENV: ${nodeEnv}, Flag: ${seedingEnabled}`,
      );
    }
  }

  @Post('demo-data')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  async seedDemoData(
    @Body() seedDemoDto: SeedDemoDto,
  ): Promise<ReturnType<SeedService['seedDemoData']>> {
    this.checkSeedingAllowed();

    this.logger.log(`📦 Seeding demo data for ${seedDemoDto.email}`);

    const result = await this.seedService.seedDemoData(seedDemoDto.email);

    this.logger.log(`Demo data seeded successfully for ${seedDemoDto.email}`);

    return result;
  }

  @Post('reset-demo-data')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  async updateDemoRoles(
    @Request() req: AuthenticatedRequest,
  ): Promise<ReturnType<SeedService['updateDemoDataRoles']>> {
    this.checkSeedingAllowed();

    this.logger.warn(
      `⚠️ Role promotion to SUPERADMIN requested by user ${req.user.id}`,
    );

    const result = await this.seedService.updateDemoDataRoles(req.user.email);

    this.logger.log(
      `Site memberships promoted to SUPERADMIN for ${req.user.email}`,
    );

    return result;
  }

  @Post('module/:module')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  seedModule(
    @Request() req: AuthenticatedRequest,
    @Param('module') module: string,
  ): never {
    this.checkSeedingAllowed();

    this.logger.warn(
      `⚠️ Module seeding for "${module}" requested by user ${req.user.id} — not implemented`,
    );

    throw new NotImplementedException(
      `Module seeding for "${module}" is not yet implemented. ` +
        `Implement SeedService.seedModule(email, module) first.`,
    );
  }
}
