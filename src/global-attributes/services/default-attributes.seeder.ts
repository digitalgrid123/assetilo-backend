import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DEFAULT_HEALTH_STATUS,
  DEFAULT_CRITICALITY,
  DEFAULT_ASSET_STATE,
  DEFAULT_COMPLIANCE_STATUS,
} from '../config/default-attributes.config';
import { HealthStatus } from '../entities/health-status.entity';
import { Criticality } from '../entities/criticality.entity';
import { AssetState } from '../entities/asset-state.entity';
import { ComplianceStatus } from '../entities/compliance-status.entity';

@Injectable()
export class DefaultAttributesSeeder {
  constructor(
    @InjectRepository(HealthStatus)
    private healthStatusRepository: Repository<HealthStatus>,
    @InjectRepository(Criticality)
    private criticalityRepository: Repository<Criticality>,
    @InjectRepository(AssetState)
    private assetStateRepository: Repository<AssetState>,
    @InjectRepository(ComplianceStatus)
    private complianceStatusRepository: Repository<ComplianceStatus>,
  ) {}

  async seedHealthStatusDefaults(
    siteId: number,
    organizationId: number,
    userId: number,
  ): Promise<void> {
    console.log(`[Seeder] Starting Health Status seed for siteId: ${siteId}`);

    // Check if ANY health status records exist for this site
    const existingCount = await this.healthStatusRepository.count({
      where: { siteId: siteId },
    });

    if (existingCount > 0) {
      console.log(
        `[Seeder] ⚠️  ${existingCount} Health Status records already exist for siteId ${siteId}, skipping seed`,
      );
      return;
    }

    for (const defaultHealth of DEFAULT_HEALTH_STATUS) {
      const systemCode = await this.generateSystemCode(
        siteId,
        organizationId,
        'HS',
        this.healthStatusRepository,
      );

      const healthStatus = this.healthStatusRepository.create({
        name: defaultHealth.name,
        color: defaultHealth.color,
        description: defaultHealth.description || null,
        systemCode,
        siteId: siteId,
        organizationId: organizationId,
        createdBy: userId,
        isActive: true,
      });

      try {
        const saved = await this.healthStatusRepository.save(healthStatus);
        console.log(
          `[Seeder] ✓ Created Health Status '${saved.name}' (ID: ${saved.id}, systemCode: ${saved.systemCode}, siteId: ${saved.siteId})`,
        );
      } catch (error) {
        console.error(
          `[Seeder] ✗ Error saving Health Status '${defaultHealth.name}':`,
          error,
        );
        throw error;
      }
    }
  }

  async seedCriticalityDefaults(
    siteId: number,
    organizationId: number,
    userId: number,
  ): Promise<void> {
    console.log(`[Seeder] Starting Criticality seed for siteId: ${siteId}`);

    // Check if ANY criticality records exist for this site
    const existingCount = await this.criticalityRepository.count({
      where: { siteId: siteId },
    });

    if (existingCount > 0) {
      console.log(
        `[Seeder] ⚠️  ${existingCount} Criticality records already exist for siteId ${siteId}, skipping seed`,
      );
      return;
    }

    for (const defaultCriticality of DEFAULT_CRITICALITY) {
      const systemCode = await this.generateSystemCode(
        siteId,
        organizationId,
        'CR',
        this.criticalityRepository,
      );

      const criticality = this.criticalityRepository.create({
        name: defaultCriticality.name,
        level: defaultCriticality.level,
        description: defaultCriticality.description || null,
        systemCode,
        siteId: siteId,
        organizationId: organizationId,
        createdBy: userId,
        isActive: true,
      });

      try {
        const saved = await this.criticalityRepository.save(criticality);
        console.log(
          `[Seeder] ✓ Created Criticality '${saved.name}' (ID: ${saved.id}, systemCode: ${saved.systemCode}, siteId: ${saved.siteId})`,
        );
      } catch (error) {
        console.error(
          `[Seeder] ✗ Error saving Criticality '${defaultCriticality.name}':`,
          error,
        );
        throw error;
      }
    }
  }

  async seedAssetStateDefaults(
    siteId: number,
    organizationId: number,
    userId: number,
  ): Promise<void> {
    console.log(`[Seeder] Starting Asset State seed for siteId: ${siteId}`);

    for (const defaultState of DEFAULT_ASSET_STATE) {
      // Check if this specific state already exists for this site
      const existing = await this.assetStateRepository.findOne({
        where: { siteId, name: defaultState.name },
      });

      if (existing) {
        // Make sure isDefault is correctly set even on existing ones
        if (!existing.isDefault) {
          await this.assetStateRepository.update(
            { id: existing.id },
            { isDefault: true },
          );
          console.log(
            `[Seeder] ✓ Updated '${existing.name}' to isDefault=true for siteId: ${siteId}`,
          );
        }
        continue;
      }

      // State doesn't exist — create it
      const systemCode = await this.generateSystemCode(
        siteId,
        organizationId,
        'AS',
        this.assetStateRepository,
      );

      const assetState = this.assetStateRepository.create({
        name: defaultState.name,
        description: defaultState.description || null,
        systemCode,
        siteId,
        organizationId,
        createdBy: userId,
        isActive: true,
        isDefault: defaultState.isDefault ?? false,
      });

      try {
        const saved = await this.assetStateRepository.save(assetState);
        console.log(
          `[Seeder] ✓ Created Asset State '${saved.name}' (ID: ${saved.id}, systemCode: ${saved.systemCode}, siteId: ${saved.siteId})`,
        );
      } catch (error) {
        console.error(
          `[Seeder] ✗ Error saving Asset State '${defaultState.name}':`,
          error,
        );
        throw error;
      }
    }
  }

  async seedComplianceStatusDefaults(
    siteId: number,
    organizationId: number,
    userId: number,
  ): Promise<void> {
    console.log(
      `[Seeder] Starting Compliance Status seed for siteId: ${siteId}`,
    );

    // Check if ANY compliance status records exist for this site
    const existingCount = await this.complianceStatusRepository.count({
      where: { siteId: siteId },
    });

    if (existingCount > 0) {
      console.log(
        `[Seeder] ⚠️  ${existingCount} Compliance Status records already exist for siteId ${siteId}, skipping seed`,
      );
      return;
    }

    for (const defaultStatus of DEFAULT_COMPLIANCE_STATUS) {
      const systemCode = await this.generateSystemCode(
        siteId,
        organizationId,
        'CS',
        this.complianceStatusRepository,
      );

      const complianceStatus = this.complianceStatusRepository.create({
        name: defaultStatus.name,
        description: defaultStatus.description || null,
        systemCode,
        siteId: siteId,
        organizationId: organizationId,
        createdBy: userId,
        isActive: true,
      });

      try {
        const saved =
          await this.complianceStatusRepository.save(complianceStatus);
        console.log(
          `[Seeder] ✓ Created Compliance Status '${saved.name}' (ID: ${saved.id}, systemCode: ${saved.systemCode}, siteId: ${saved.siteId})`,
        );
      } catch (error) {
        console.error(
          `[Seeder] ✗ Error saving Compliance Status '${defaultStatus.name}':`,
          error,
        );
        throw error;
      }
    }
  }

  private async generateSystemCode(
    siteId: number,
    organizationId: number,
    prefix: string,
    repository: Repository<
      HealthStatus | Criticality | AssetState | ComplianceStatus
    >,
  ): Promise<string> {
    // Generate unique system code by including siteId in the format
    // Format: PREFIX-SITEID-COUNTER (e.g., HS-35-1, CS-35-1)

    const result = await repository
      .createQueryBuilder('attr')
      .where('attr.siteId = :siteId', { siteId })
      .andWhere('attr.systemCode LIKE :prefix', {
        prefix: `${prefix}-${siteId}-%`,
      })
      .select('attr.systemCode', 'systemCode')
      .orderBy(
        `CAST(SUBSTRING_INDEX(attr.systemCode, '-', -1) AS UNSIGNED)`,
        'DESC',
      )
      .limit(1)
      .getRawOne<{ systemCode?: string }>();

    let counter = 1;
    if (result?.systemCode) {
      // Extract counter from format: PREFIX-SITEID-COUNTER
      const match = result.systemCode.match(
        new RegExp(`${prefix}-${siteId}-(\\d+)$`),
      );
      if (match?.[1]) {
        counter = parseInt(match[1], 10) + 1;
      }
    }

    return `${prefix}-${siteId}-${counter}`;
  }

  async seedAllDefaults(
    siteId: number,
    organizationId: number,
    userId: number,
  ): Promise<void> {
    console.log(`[Seeder] ========================================`);
    console.log(`[Seeder] Starting default attributes seed`);
    console.log(`[Seeder] Site ID: ${siteId}`);
    console.log(`[Seeder] Organization ID: ${organizationId}`);
    console.log(`[Seeder] User ID: ${userId}`);
    console.log(`[Seeder] ========================================`);

    try {
      await this.seedHealthStatusDefaults(siteId, organizationId, userId);
      await this.seedCriticalityDefaults(siteId, organizationId, userId);
      await this.seedAssetStateDefaults(siteId, organizationId, userId);
      await this.seedComplianceStatusDefaults(siteId, organizationId, userId);

      console.log(`[Seeder] ========================================`);
      console.log(
        `[Seeder] ✓ All default attributes seeded for site ${siteId}`,
      );
      console.log(`[Seeder] ========================================`);
    } catch (error) {
      console.error(`[Seeder] ✗ Error during seeding:`, error);
      throw error;
    }
  }
}
