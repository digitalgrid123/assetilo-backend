import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AgentConfiguration } from '../entities/agent-configuration.entity';
import { AgentType } from '../entities/agent-alert.entity';

@Injectable()
export class AgentConfigurationService {
  private readonly logger = new Logger(AgentConfigurationService.name);

  constructor(
    @InjectRepository(AgentConfiguration)
    private agentConfigRepository: Repository<AgentConfiguration>,
  ) {}

  /**
   * Get agent configuration for a site
   */
  async getSiteAgentConfig(
    siteId: number,
    agentType: AgentType,
  ): Promise<AgentConfiguration | null> {
    return this.agentConfigRepository.findOne({
      where: { siteId, agentType },
    });
  }

  /**
   * Get agent configuration for an organization
   */
  async getOrgAgentConfig(
    organizationId: number,
    agentType: AgentType,
  ): Promise<AgentConfiguration | null> {
    return this.agentConfigRepository.findOne({
      where: { organizationId, agentType },
    });
  }

  /**
   * Get all agent configurations for a site
   */
  async getSiteAllAgentConfigs(siteId: number): Promise<AgentConfiguration[]> {
    return this.agentConfigRepository.find({
      where: { siteId },
    });
  }

  /**
   * Get all agent configurations for an organization
   */
  async getOrgAllAgentConfigs(
    organizationId: number,
  ): Promise<AgentConfiguration[]> {
    return this.agentConfigRepository.find({
      where: { organizationId },
    });
  }

  /**
   * Check if an agent is enabled for a site
   */
  async isSiteAgentEnabled(
    siteId: number,
    agentType: AgentType,
  ): Promise<boolean> {
    const config = await this.getSiteAgentConfig(siteId, agentType);
    if (config) return config.isEnabled;

    // Default: Finance is enabled, others disabled
    return agentType === AgentType.FINANCE;
  }

  /**
   * Check if an agent is enabled for an organization
   */
  async isOrgAgentEnabled(
    organizationId: number,
    agentType: AgentType,
  ): Promise<boolean> {
    const config = await this.getOrgAgentConfig(organizationId, agentType);
    if (config) return config.isEnabled;

    // Default: Finance is enabled, others disabled
    return agentType === AgentType.FINANCE;
  }

  /**
   * Enable/disable an agent for a site
   */
  async setSiteAgentStatus(
    siteId: number,
    agentType: AgentType,
    isEnabled: boolean,
    userId?: number | null,
  ): Promise<AgentConfiguration> {
    let config = await this.getSiteAgentConfig(siteId, agentType);

    if (!config) {
      config = this.agentConfigRepository.create({
        siteId,
        agentType,
        isEnabled,
        lastModifiedBy: userId ?? null,
      });
    } else {
      config.isEnabled = isEnabled;
      config.lastModifiedBy = userId ?? null;
      config.lastModifiedNote = `Updated to ${isEnabled ? 'enabled' : 'disabled'}`;
    }

    return this.agentConfigRepository.save(config);
  }

  /**
   * Enable/disable an agent for an organization
   */
  async setOrgAgentStatus(
    organizationId: number,
    agentType: AgentType,
    isEnabled: boolean,
    userId?: number | null,
  ): Promise<AgentConfiguration> {
    let config = await this.getOrgAgentConfig(organizationId, agentType);

    if (!config) {
      config = this.agentConfigRepository.create({
        organizationId,
        agentType,
        isEnabled,
        lastModifiedBy: userId ?? null,
      });
    } else {
      config.isEnabled = isEnabled;
      config.lastModifiedBy = userId ?? null;
      config.lastModifiedNote = `Updated to ${isEnabled ? 'enabled' : 'disabled'}`;
    }

    return this.agentConfigRepository.save(config);
  }
  async activateSiteAgent(
    siteId: number,
    agentType: AgentType,
    userId?: number | null,
  ): Promise<AgentConfiguration> {
    return this.setSiteAgentStatus(siteId, agentType, true, userId);
  }

  /**
   * Deactivate an agent for a site
   */
  async deactivateSiteAgent(
    siteId: number,
    agentType: AgentType,
    userId?: number | null,
  ): Promise<AgentConfiguration> {
    return this.setSiteAgentStatus(siteId, agentType, false, userId);
  }

  /**
   * Activate an agent for an organization
   */
  async activateOrgAgent(
    organizationId: number,
    agentType: AgentType,
    userId?: number | null,
  ): Promise<AgentConfiguration> {
    return this.setOrgAgentStatus(organizationId, agentType, true, userId);
  }

  /**
   * Deactivate an agent for an organization
   */
  async deactivateOrgAgent(
    organizationId: number,
    agentType: AgentType,
    userId?: number | null,
  ): Promise<AgentConfiguration> {
    return this.setOrgAgentStatus(organizationId, agentType, false, userId);
  }
}
