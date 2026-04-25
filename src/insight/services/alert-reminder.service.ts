import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { AgentAlert, AlertStatus } from '../entities/agent-alert.entity';

import { CacheService } from '../../cache/cache.service';

@Injectable()
export class AlertReminderService {
  private readonly logger = new Logger(AlertReminderService.name);

  constructor(
    @InjectRepository(AgentAlert)
    private alertRepository: Repository<AgentAlert>,
    private cacheService: CacheService,
  ) {}

  /**
   * Check for alerts that need to be re-reminded based on remindAt time
   * Runs every 5 minutes
   */
  @Cron('*/5 * * * *')
  async processReminders(): Promise<void> {
    try {
      const now = new Date();

      // Find alerts that have passed their remind time
      const alertsToReactivate = await this.alertRepository.find({
        where: {
          remindAt: LessThan(now),
          status: AlertStatus.DISMISSED,
        },
      });

      if (alertsToReactivate.length === 0) {
        return;
      }

      this.logger.log(`Processing ${alertsToReactivate.length} reminder(s)...`);

      const updates: AgentAlert[] = [];
      const siteIds = new Set<number>();
      const orgIds = new Set<number>();

      for (const alert of alertsToReactivate) {
        // Reactivate the alert
        alert.status = AlertStatus.ACTIVE;
        alert.remindAt = null; // Clear the reminder
        updates.push(alert);

        // Collect scopes for cache invalidation
        if (alert.siteId) siteIds.add(alert.siteId);
        if (alert.organizationId) orgIds.add(alert.organizationId);
      }

      // Batch update
      await this.alertRepository.save(updates);

      // Invalidate caches
      for (const siteId of siteIds) {
        await this.cacheService.delPattern(`agent:alerts:site:${siteId}:*`);
      }

      for (const orgId of orgIds) {
        await this.cacheService.delPattern(`agent:alerts:org:${orgId}:*`);
      }

      this.logger.log(
        `Successfully reactivated ${updates.length} alert(s) from reminders`,
      );
    } catch (error) {
      this.logger.error('Failed to process reminders', error);
    }
  }

  /**
   * Get alerts that are snoozed (have remindAt set)
   */
  async getSnoozedAlerts(siteId?: number, organizationId?: number) {
    const query = this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.remindAt IS NOT NULL')
      .andWhere('alert.remindAt > :now', { now: new Date() });

    if (siteId) {
      query.andWhere('alert.siteId = :siteId', { siteId });
    }

    if (organizationId) {
      query.andWhere('alert.organizationId = :organizationId', {
        organizationId,
      });
    }

    return query.orderBy('alert.remindAt', 'ASC').getMany();
  }

  /**
   * Manually trigger reminder for an alert
   */
  async triggerReminderNow(alertId: number): Promise<AgentAlert | null> {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId },
    });

    if (!alert || !alert.remindAt) {
      return null;
    }

    alert.status = AlertStatus.ACTIVE;
    alert.remindAt = null;

    const updated = await this.alertRepository.save(alert);

    // Invalidate caches
    if (alert.siteId) {
      await this.cacheService.delPattern(`agent:alerts:site:${alert.siteId}:*`);
    }
    if (alert.organizationId) {
      await this.cacheService.delPattern(
        `agent:alerts:org:${alert.organizationId}:*`,
      );
    }

    return updated;
  }

  /**
   * Extend snooze time for an alert
   */
  async extendSnooze(
    alertId: number,
    minutesFromNow: number,
  ): Promise<AgentAlert | null> {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId },
    });

    if (!alert || !alert.remindAt) {
      return null;
    }

    alert.remindAt = new Date(Date.now() + minutesFromNow * 60 * 1000);

    const updated = await this.alertRepository.save(alert);

    // Invalidate caches
    if (alert.siteId) {
      await this.cacheService.delPattern(`agent:alerts:site:${alert.siteId}:*`);
    }
    if (alert.organizationId) {
      await this.cacheService.delPattern(
        `agent:alerts:org:${alert.organizationId}:*`,
      );
    }

    return updated;
  }
}
