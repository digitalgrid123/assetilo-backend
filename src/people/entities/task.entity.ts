import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Asset } from '../../asset/entities/asset.entity';
import { Site } from '../../organization/entities/site.entity';

export enum TaskStatus {
  SCHEDULED = 'SCHEDULED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  OVERDUE = 'OVERDUE',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
  ESCALATED = 'ESCALATED',
}

export enum TaskPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum TaskSourceType {
  MANUAL = 'MANUAL',
  MAINTENANCE_SCHEDULE = 'MAINTENANCE_SCHEDULE',
}

@Entity('tasks')
@Index(['siteId', 'createdAt'])
@Index(['assignedToId', 'status'])
@Index(['assetId', 'status'])
@Index(['dueDate', 'status'])
@Index(['createdBy', 'createdAt'])
export class Task {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  siteId: number;

  @ManyToOne(() => Site)
  @JoinColumn({ name: 'siteId' })
  site: Site;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column()
  assetId: number;

  @ManyToOne(() => Asset, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assetId' })
  asset: Asset;

  @Column()
  assignedToId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assignedToId' })
  assignedTo: User;

  @Column({ type: 'varchar', length: 50, default: TaskStatus.SCHEDULED })
  status: TaskStatus;

  @Column({ type: 'varchar', length: 50, default: TaskPriority.MEDIUM })
  priority: TaskPriority;

  @Column()
  dueDate: Date;

  @Column({ type: 'varchar', length: 50, default: TaskSourceType.MANUAL })
  sourceType: TaskSourceType;

  @Column({ nullable: true })
  maintenanceScheduleId?: number;

  @Column()
  createdBy: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdBy' })
  creator: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true, type: 'timestamp' })
  completedAt?: Date | null;
}
