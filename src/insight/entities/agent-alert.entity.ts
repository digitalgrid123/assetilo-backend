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

  @Column({
    type: 'enum',
    enum: AgentType,
  })
  agentType: AgentType;

  // siteId is nullable — null means this is a global/org-level alert
  @Column({ nullable: true })
  siteId: number | null;

  // organizationId is set for global alerts
  @Column({ nullable: true })
  organizationId: number | null;

  @Column({
    type: 'enum',
    enum: AlertScope,
    default: AlertScope.SITE,
  })
  scope: AlertScope;

  @Column({ nullable: true })
  assetId: number;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
    default: AlertSeverity.MEDIUM,
  })
  severity: AlertSeverity;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'text', nullable: true })
  aiAnalysis: string;

  @Column({ type: 'text', nullable: true })
  actionRequired: string;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.ACTIVE,
  })
  status: AlertStatus;

  @Column({ type: 'json', nullable: true })
  metadata: {
    affectedAssets?: number[];
    metricValue?: number;
    threshold?: number;
    trend?: string;
    estimatedImpact?: string;
    // Global-specific metadata
    totalSites?: number;
    affectedSites?: number;
    siteSummaries?: Array<{
      siteId: number;
      siteName: string;
      value: number;
    }>;
  };

  @Column({ nullable: true })
  dismissedBy: number;

  @Column({ nullable: true })
  dismissedAt: Date;

  @Column({ type: 'text', nullable: true })
  dismissalReason: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => Site, { nullable: true })
  @JoinColumn({ name: 'siteId' })
  site: Site | null;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization | null;

  @ManyToOne(() => Asset, { nullable: true })
  @JoinColumn({ name: 'assetId' })
  asset: Asset;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'dismissedBy' })
  dismisser: User;
}
