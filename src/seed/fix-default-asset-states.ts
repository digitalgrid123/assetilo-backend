// src/seed/fix-default-asset-states.ts
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AssetState } from '../global-attributes/entities/asset-state.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';

const DEFAULT_STATE_NAMES = [
  'In use',
  'Available',
  'Damaged',
  'Lost/Missing',
  'Under repair',
  'Leased',
  'Retired',
];

@Injectable()
export class FixDefaultAssetStatesService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(AssetState)
    private assetStateRepository: Repository<AssetState>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Self-check: if "Under repair" and "Retired" already exist
    // and "In repair" does NOT exist — already fully corrected, skip
    const underRepairExists = await this.assetStateRepository.findOne({
      where: { name: 'Under repair', isDefault: true },
    });

    const retiredExists = await this.assetStateRepository.findOne({
      where: { name: 'Retired', isDefault: true },
    });

    const inRepairExists = await this.assetStateRepository.findOne({
      where: { name: 'In repair' },
    });

    if (underRepairExists && retiredExists && !inRepairExists) {
      console.log('[Fix] ✓ Asset states already up to date, skipping');
      return;
    }

    console.log('[Fix] Starting asset state corrections...');

    // 1. Mark existing default state names as isDefault: true
    const result = await this.assetStateRepository.update(
      { name: In(DEFAULT_STATE_NAMES), isDefault: false },
      { isDefault: true },
    );
    if ((result.affected ?? 0) > 0) {
      console.log(
        `[Fix] ✓ Marked ${result.affected} existing asset states as default`,
      );
    }

    // 2. Rename "In repair" → "Under repair" across all sites
    const renameResult = await this.assetStateRepository.update(
      { name: 'In repair' },
      { name: 'Under repair', isDefault: true },
    );
    if ((renameResult.affected ?? 0) > 0) {
      console.log(
        `[Fix] ✓ Renamed ${renameResult.affected} "In repair" → "Under repair"`,
      );
    }

    // 3. Add "Retired" to any site that doesn't have it yet
    const sites = await this.siteRepository.find();
    let retiredAdded = 0;

    for (const site of sites) {
      const existing = await this.assetStateRepository.findOne({
        where: { siteId: site.id, name: 'Retired' },
      });

      if (existing) continue;

      // Find the organization superadmin (user who created the org)
      const organization = await this.organizationRepository.findOne({
        where: { id: site.organizationId },
      });

      if (!organization) {
        console.log(
          `[Fix] ⚠️  Organization not found for site ${site.id}, skipping`,
        );
        continue;
      }

      const count = await this.assetStateRepository.count({
        where: { siteId: site.id },
      });

      await this.assetStateRepository.save(
        this.assetStateRepository.create({
          name: 'Retired',
          description: 'Asset has been retired from use',
          systemCode: `AS-${site.id}-${count + 1}`,
          siteId: site.id,
          organizationId: site.organizationId,
          isDefault: true,
          isActive: true,
          createdBy: organization.createdBy,
        }),
      );
      retiredAdded++;
    }

    if (retiredAdded > 0) {
      console.log(`[Fix] ✓ Added "Retired" state to ${retiredAdded} site(s)`);
    }

    console.log('[Fix] ✓ Asset state corrections complete');
  }
}
