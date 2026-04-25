import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Site } from '../../organization/entities/site.entity';
import { Asset } from '../../asset/entities/asset.entity';
import { User } from '../../auth/entities/user.entity';
import { Organization } from '../../organization/entities/organization.entity';

export enum AgentType {
  HEALTH = 'health',
  FINANCE = 'finance',
  UTILIZATION = 'utilization',
  COMPLIANCE = 'compliance',
  MAINTENANCE = 'maintenance',
}

export enum AlertSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
}

export enum AlertScope {
  SITE = 'site',
  GLOBAL = 'global',
}

@Entity('agent_alerts')
export class AgentAlert {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'enum', enum: AgentType })
  agentType: AgentType;

  @Column({ type: 'int', nullable: true })
  siteId: number | null;

  @Column({ type: 'int', nullable: true })
  organizationId: number | null;

  @Column({ type: 'enum', enum: AlertScope, default: AlertScope.SITE })
  scope: AlertScope;

  @Column({ type: 'int', nullable: true })
  assetId: number | null;

  @Column({ type: 'enum', enum: AlertSeverity, default: AlertSeverity.MEDIUM })
  severity: AlertSeverity;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'text', nullable: true })
  aiAnalysis: string | null;

  @Column({ type: 'text', nullable: true })
  actionRequired: string | null;

  @Column({ type: 'enum', enum: AlertStatus, default: AlertStatus.ACTIVE })
  status: AlertStatus;

  @Column({ type: 'json', nullable: true })
  metadata: {
    affectedAssets?: number[];
    metricValue?: number;
    threshold?: number;
    trend?: string;
    estimatedImpact?: string;
    deduplicationKey?: string;
    totalSites?: number;
    affectedSites?: number;
    siteSummaries?: Array<{
      siteId: number;
      siteName: string;
      value: number;
    }>;
    tasks?: Array<{
      id: string;
      title: string;
      info: string;
      assignee?: string;
      status: 'pending' | 'approved' | 'ignored';
      actionLabel?: string;
    }>;
  } | null;

  @Column({ type: 'int', nullable: true })
  dismissedBy: number | null;

  @Column({ type: 'datetime', nullable: true })
  dismissedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  dismissalReason: string | null;

  @Column({ type: 'datetime', nullable: true })
  remindAt: Date | null;

  @Column({ type: 'int', nullable: true })
  remindedBy: number | null;

  @Column({ type: 'int', default: 0 })
  reminderCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Site, { nullable: true })
  @JoinColumn({ name: 'siteId' })
  site: Site | null;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization | null;

  @ManyToOne(() => Asset, { nullable: true })
  @JoinColumn({ name: 'assetId' })
  asset: Asset | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'dismissedBy' })
  dismisser: User | null;
}
