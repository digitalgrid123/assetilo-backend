import { Injectable, OnApplicationBootstrap, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AssetState } from '../global-attributes/entities/asset-state.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';
import { CacheService } from '../cache/cache.service';

const DEFAULT_STATE_NAMES = [
  'In use',
  'Available',
  'Damaged',
  'Lost/Missing',
  'Under repair',
  'Leased',
  'Retired',
];

const LOCK_KEY = 'fix:asset-states:lock';
const LOCK_TTL_SECONDS = 300; // 5 minutes
const CHECK_KEY = 'fix:asset-states:completed';
const ONE_YEAR_SECONDS = 86_400 * 365;

@Injectable()
export class FixDefaultAssetStatesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(FixDefaultAssetStatesService.name);

  constructor(
    @InjectRepository(AssetState)
    private assetStateRepository: Repository<AssetState>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    private cacheService: CacheService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.runMigration();
    } catch (error) {
      this.logger.error('Asset state migration failed:', error);
    }
  }

  private async runMigration(): Promise<void> {
    const alreadyCompleted = await this.cacheService.get<boolean>(CHECK_KEY);
    if (alreadyCompleted) {
      this.logger.log('[Fix] ✓ Asset states migration already completed');
      return;
    }

    const needsMigration = await this.checkIfMigrationNeeded();
    if (!needsMigration) {
      this.logger.log('[Fix] ✓ Asset states already up to date');
      await this.cacheService.set(CHECK_KEY, true, ONE_YEAR_SECONDS);
      return;
    }

    const lockAcquired = await this.acquireLockAtomic();
    if (!lockAcquired) {
      this.logger.log(
        '[Fix] ⏸  Another instance is running migration, skipping',
      );
      return;
    }

    try {
      this.logger.log('[Fix] Starting asset state corrections...');

      const stillNeeds = await this.checkIfMigrationNeeded();
      if (!stillNeeds) {
        this.logger.log(
          '[Fix] ✓ Migration completed by another instance, skipping',
        );
        await this.cacheService.set(CHECK_KEY, true, ONE_YEAR_SECONDS);
        return;
      }

      await this.performMigration();
      await this.cacheService.set(CHECK_KEY, true, ONE_YEAR_SECONDS);
      this.logger.log('[Fix] ✓ Asset state corrections complete');
    } finally {
      await this.releaseLock();
    }
  }

  private async checkIfMigrationNeeded(): Promise<boolean> {
    const relevant = await this.assetStateRepository.find({
      where: [
        { name: 'Under repair', isDefault: true },
        { name: 'Retired', isDefault: true },
        { name: 'In repair' },
      ],
      select: ['name', 'isDefault'],
    });

    const hasUnderRepair = relevant.some(
      (s) => s.name === 'Under repair' && s.isDefault,
    );
    const hasRetired = relevant.some(
      (s) => s.name === 'Retired' && s.isDefault,
    );
    const hasInRepair = relevant.some((s) => s.name === 'In repair');

    return !hasUnderRepair || !hasRetired || hasInRepair;
  }

  private async acquireLockAtomic(): Promise<boolean> {
    try {
      const lockValue = `${process.pid}-${Date.now()}`;
      const client = this.cacheService.getClient();

      const result = await client.set(
        LOCK_KEY,
        lockValue,
        'EX',
        LOCK_TTL_SECONDS,
        'NX',
      );

      return result === 'OK';
    } catch (error) {
      this.logger.error('Failed to acquire lock:', error);
      return false;
    }
  }

  private async releaseLock(): Promise<void> {
    try {
      await this.cacheService.del(LOCK_KEY);
    } catch (error) {
      this.logger.error('Failed to release lock:', error);
    }
  }

  private async performMigration(): Promise<void> {
    const markResult = await this.assetStateRepository.update(
      { name: In(DEFAULT_STATE_NAMES), isDefault: false },
      { isDefault: true },
    );
    if ((markResult.affected ?? 0) > 0) {
      this.logger.log(
        `[Fix] ✓ Marked ${markResult.affected} existing asset states as default`,
      );
    }

    const renameResult = await this.assetStateRepository.update(
      { name: 'In repair' },
      { name: 'Under repair', isDefault: true },
    );
    if ((renameResult.affected ?? 0) > 0) {
      this.logger.log(
        `[Fix] ✓ Renamed ${renameResult.affected} "In repair" → "Under repair"`,
      );
    }

    const sites = await this.siteRepository.find();
    if (sites.length === 0) return;

    const siteIds = sites.map((s) => s.id);
    const orgIds = [...new Set(sites.map((s) => s.organizationId))];

    const existingRetired = await this.assetStateRepository.find({
      where: { name: 'Retired', siteId: In(siteIds) },
      select: ['siteId'],
    });
    const sitesWithRetired = new Set(
      existingRetired.map((s) => Number(s.siteId)),
    );

    const organizations = await this.organizationRepository.find({
      where: { id: In(orgIds) },
      select: ['id', 'createdBy'],
    });
    const orgMap = new Map(organizations.map((o) => [o.id, o]));

    const countRows: { siteId: string; cnt: string }[] =
      await this.assetStateRepository
        .createQueryBuilder('s')
        .select('s.siteId', 'siteId')
        .addSelect('COUNT(*)', 'cnt')
        .where('s.siteId IN (:...siteIds)', { siteIds })
        .groupBy('s.siteId')
        .getRawMany();
    const countMap = new Map(
      countRows.map((r) => [Number(r.siteId), parseInt(r.cnt, 10)]),
    );

    const toCreate: AssetState[] = [];
    for (const site of sites) {
      if (sitesWithRetired.has(site.id)) continue;

      const organization = orgMap.get(site.organizationId);
      if (!organization) {
        this.logger.warn(
          `[Fix] ⚠️  Organization not found for site ${site.id}, skipping`,
        );
        continue;
      }

      const count = countMap.get(site.id) ?? 0;

      toCreate.push(
        this.assetStateRepository.create({
          name: 'Retired',
          description: 'Asset has been retired from use',
          systemCode: `AS-${site.id}-${count + 1}-${Date.now()}`,
          siteId: site.id,
          organizationId: site.organizationId,
          isDefault: true,
          isActive: true,
          createdBy: organization.createdBy,
        }),
      );
    }

    if (toCreate.length > 0) {
      await this.assetStateRepository.save(toCreate);
      this.logger.log(
        `[Fix] ✓ Added "Retired" state to ${toCreate.length} site(s)`,
      );
    }
  }
}
