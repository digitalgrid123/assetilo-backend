import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { Asset } from './asset.entity';
import { User } from '../../auth/entities/user.entity';

export enum AuditActionType {
  ASSET_CREATED = 'ASSET_CREATED',
  STATUS_UPDATED = 'STATUS_UPDATED',
  LOCATION_CHANGED = 'LOCATION_CHANGED',
  COMPLIANCE_UPDATED = 'COMPLIANCE_UPDATED',
  HEALTH_UPDATED = 'HEALTH_UPDATED',
  STATE_UPDATED = 'STATE_UPDATED',
  CRITICALITY_UPDATED = 'CRITICALITY_UPDATED',
  CATEGORY_UPDATED = 'CATEGORY_UPDATED',
  DEPARTMENT_UPDATED = 'DEPARTMENT_UPDATED',
  ASSIGNED_TO_UPDATED = 'ASSIGNED_TO_UPDATED',
  MAINTAINED_BY_UPDATED = 'MAINTAINED_BY_UPDATED',
  MAINTENANCE_SCHEDULE_UPDATED = 'MAINTENANCE_SCHEDULE_UPDATED',
  FAILURE_PROBABILITY_UPDATED = 'FAILURE_PROBABILITY_UPDATED',
  MAINTENANCE_COMPLETED = 'MAINTENANCE_COMPLETED',
  ASSET_UPDATED = 'ASSET_UPDATED',
  DOCUMENT_ADDED = 'DOCUMENT_ADDED',
  DOCUMENT_REMOVED = 'DOCUMENT_REMOVED',
}

@Entity('asset_audit_logs')
@Index(['assetId', 'createdAt'])
@Index(['actionType'])
export class AssetAuditLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  actionType: AuditActionType;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  oldValue: string | null;

  @Column({ type: 'text', nullable: true })
  newValue: string | null;

  @Column()
  assetId: number;

  @ManyToOne(() => Asset, (asset) => asset.auditLogs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assetId' })
  asset: Asset;

  @Column()
  performedBy: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'performedBy' })
  user: User;

  @CreateDateColumn()
  createdAt: Date;
}
