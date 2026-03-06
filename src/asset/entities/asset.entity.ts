import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Site } from '../../organization/entities/site.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { Location } from '../../global-attributes/entities/location.entity';
import { ComplianceStatus } from '../../global-attributes/entities/compliance-status.entity';
import { HealthStatus } from '../../global-attributes/entities/health-status.entity';
import { AssetState } from '../../global-attributes/entities/asset-state.entity';
import { Criticality } from '../../global-attributes/entities/criticality.entity';
import { Category } from '../../global-attributes/entities/category.entity';
import { Department } from '../../global-attributes/entities/department.entity';
import { User } from '../../auth/entities/user.entity';
import { AssetUpdate } from './asset-update.entity';
import { AssetAuditLog } from './asset-audit-log.entity';
import { AssetDocument } from './asset-document.entity';

export enum MaintenanceScheduleFrequency {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  QUARTERLY = 'QUARTERLY',
  YEARLY = 'YEARLY',
  CUSTOM = 'CUSTOM',
}

export interface MaintenanceScheduleConfig {
  frequency: MaintenanceScheduleFrequency;
  customDays?: number[];
  startDate: Date;
  endDate?: Date | null;
  neverEnding: boolean;
  excludeWeekends?: boolean;
}

@Entity('assets')
@Index(['siteId', 'isActive'])
@Index(['organizationId', 'isActive'])
@Index(['assetTagId'])
@Index(['siteId', 'categoryId'])
@Index(['siteId', 'healthStatusId'])
@Index(['siteId', 'assetStateId'])
@Index(['siteId', 'complianceStatusId'])
@Index(['siteId', 'criticalityId'])
@Index(['siteId', 'departmentId'])
@Index(['siteId', 'locationId'])
@Index(['siteId', 'assignedToId'])
@Index(['siteId', 'maintainedById'])
export class Asset {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100, unique: true, nullable: true })
  assetTagId?: string | null;

  @Column({ type: 'text', nullable: true })
  assetImage: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'date', nullable: true })
  purchaseDate: Date | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  purchaseCost: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  currentValue: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  purchasedFrom: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  brand: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  model: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  serialNumber: string | null;

  @Column({ type: 'date', nullable: true })
  warrantyExpiry: Date | null;

  @Column({ type: 'boolean', default: false })
  maintenanceUpToDate: boolean;

  @Column({ type: 'date', nullable: true })
  lastMaintenanceDate: Date | null;

  @Column({ type: 'date', nullable: true })
  nextMaintenanceDate: Date | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  maintenanceScheduleFrequency: MaintenanceScheduleFrequency | null;

  @Column({
    type: 'json',
    nullable: true,
  })
  maintenanceScheduleConfig: MaintenanceScheduleConfig | null;

  @Column({ type: 'int', nullable: true })
  failureProbability: number | null;

  @Column({ nullable: true })
  locationId: number | null;

  @ManyToOne(() => Location, { nullable: true })
  @JoinColumn({ name: 'locationId' })
  location: Location | null;

  @Column({ nullable: true })
  complianceStatusId: number | null;

  @ManyToOne(() => ComplianceStatus, { nullable: true })
  @JoinColumn({ name: 'complianceStatusId' })
  complianceStatus: ComplianceStatus | null;

  @Column({ nullable: true })
  healthStatusId: number | null;

  @ManyToOne(() => HealthStatus, { nullable: true })
  @JoinColumn({ name: 'healthStatusId' })
  healthStatus: HealthStatus | null;

  @Column({ nullable: true })
  assetStateId: number | null;

  @ManyToOne(() => AssetState, { nullable: true })
  @JoinColumn({ name: 'assetStateId' })
  assetState: AssetState | null;

  @Column({ nullable: true })
  criticalityId: number | null;

  @ManyToOne(() => Criticality, { nullable: true })
  @JoinColumn({ name: 'criticalityId' })
  criticality: Criticality | null;

  @Column({ nullable: true })
  categoryId: number | null;

  @ManyToOne(() => Category, { nullable: true })
  @JoinColumn({ name: 'categoryId' })
  category: Category | null;

  @Column({ nullable: true })
  departmentId: number | null;

  @ManyToOne(() => Department, { nullable: true })
  @JoinColumn({ name: 'departmentId' })
  department: Department | null;

  @Column({ nullable: true })
  assignedToId: number | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assignedToId' })
  assignedTo: User | null;

  @Column({ nullable: true })
  maintainedById: number | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'maintainedById' })
  maintainedBy: User | null;

  @Column()
  @Index()
  siteId: number;

  @ManyToOne(() => Site, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'siteId' })
  site: Site;

  @Column()
  @Index()
  organizationId: number;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  createdBy: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdBy' })
  creator: User;

  @Column({ nullable: true })
  updatedBy: number | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'updatedBy' })
  updater: User | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => AssetUpdate, (update) => update.asset)
  updates: AssetUpdate[];

  @OneToMany(() => AssetAuditLog, (log) => log.asset)
  auditLogs: AssetAuditLog[];

  @OneToMany(() => AssetDocument, (doc) => doc.asset)
  documents: AssetDocument[];
}
