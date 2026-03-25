import { Injectable, Logger } from '@nestjs/common';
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
  private readonly logger = new Logger(DefaultAttributesSeeder.name);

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
    this.logger.log(`Starting Health Status seed for siteId: ${siteId}`);

    const existingCount = await this.healthStatusRepository.count({
      where: { siteId: siteId },
    });

    if (existingCount > 0) {
      this.logger.log(
        `⚠️ ${existingCount} Health Status records already exist for siteId ${siteId}, skipping seed`,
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
        this.logger.log(
          `✓ Created Health Status '${saved.name}' (ID: ${saved.id}, systemCode: ${saved.systemCode}, siteId: ${saved.siteId})`,
        );
      } catch (error) {
        this.logger.error(
          `✗ Error saving Health Status '${defaultHealth.name}': ${error instanceof Error ? error.message : String(error)}`,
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
    this.logger.log(`Starting Criticality seed for siteId: ${siteId}`);

    const existingCount = await this.criticalityRepository.count({
      where: { siteId: siteId },
    });

    if (existingCount > 0) {
      this.logger.log(
        `⚠️ ${existingCount} Criticality records already exist for siteId ${siteId}, skipping seed`,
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
        this.logger.log(
          `✓ Created Criticality '${saved.name}' (ID: ${saved.id}, systemCode: ${saved.systemCode}, siteId: ${saved.siteId})`,
        );
      } catch (error) {
        this.logger.error(
          `✗ Error saving Criticality '${defaultCriticality.name}': ${error instanceof Error ? error.message : String(error)}`,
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
    this.logger.log(`Starting Asset State seed for siteId: ${siteId}`);

    for (const defaultState of DEFAULT_ASSET_STATE) {
      const existing = await this.assetStateRepository.findOne({
        where: { siteId, name: defaultState.name },
      });

      if (existing) {
        if (!existing.isDefault) {
          await this.assetStateRepository.update(
            { id: existing.id },
            { isDefault: true },
          );
          this.logger.log(
            `✓ Updated '${existing.name}' to isDefault=true for siteId: ${siteId}`,
          );
        }
        continue;
      }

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
        this.logger.log(
          `✓ Created Asset State '${saved.name}' (ID: ${saved.id}, systemCode: ${saved.systemCode}, siteId: ${saved.siteId})`,
        );
      } catch (error) {
        this.logger.error(
          `✗ Error saving Asset State '${defaultState.name}': ${error instanceof Error ? error.message : String(error)}`,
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
    this.logger.log(`Starting Compliance Status seed for siteId: ${siteId}`);

    const existingCount = await this.complianceStatusRepository.count({
      where: { siteId: siteId },
    });

    if (existingCount > 0) {
      this.logger.log(
        `⚠️ ${existingCount} Compliance Status records already exist for siteId ${siteId}, skipping seed`,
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
        this.logger.log(
          `✓ Created Compliance Status '${saved.name}' (ID: ${saved.id}, systemCode: ${saved.systemCode}, siteId: ${saved.siteId})`,
        );
      } catch (error) {
        this.logger.error(
          `✗ Error saving Compliance Status '${defaultStatus.name}': ${error instanceof Error ? error.message : String(error)}`,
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
    this.logger.log(`========================================`);
    this.logger.log(`Starting default attributes seed`);
    this.logger.log(`Site ID: ${siteId}`);
    this.logger.log(`Organization ID: ${organizationId}`);
    this.logger.log(`User ID: ${userId}`);
    this.logger.log(`========================================`);

    try {
      await this.seedHealthStatusDefaults(siteId, organizationId, userId);
      await this.seedCriticalityDefaults(siteId, organizationId, userId);
      await this.seedAssetStateDefaults(siteId, organizationId, userId);
      await this.seedComplianceStatusDefaults(siteId, organizationId, userId);

      this.logger.log(`========================================`);
      this.logger.log(`✓ All default attributes seeded for site ${siteId}`);
      this.logger.log(`========================================`);
    } catch (error) {
      this.logger.error(
        `✗ Error during seeding: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    }
  }
}
