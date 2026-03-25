import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { BadRequestException } from '@nestjs/common';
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
@Index(['status', 'priority', 'dueDate'])
@Index(['maintenanceScheduleId'], {
  unique: true,
  where: 'maintenanceScheduleId IS NOT NULL',
})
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

  @BeforeInsert()
  validateBeforeInsert() {
    this.validateDates();
    this.validateStatus();
  }

  @BeforeUpdate()
  validateBeforeUpdate() {
    this.validateDates();
    this.validateStatus();
    this.validateStatusTransitions();
  }

  private validateDates() {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    if (this.dueDate < sevenDaysAgo && !this.id) {
      throw new BadRequestException(
        'Due date cannot be more than 7 days in the past',
      );
    }

    if (
      this.completedAt &&
      this.createdAt &&
      this.completedAt < this.createdAt
    ) {
      throw new BadRequestException(
        'Completion date cannot be before creation date',
      );
    }

    if (this.completedAt && this.completedAt > new Date()) {
      throw new BadRequestException('Completion date cannot be in the future');
    }
  }

  private validateStatus() {
    const completedStatuses = [
      TaskStatus.COMPLETED,
      TaskStatus.RESOLVED,
      TaskStatus.CLOSED,
    ];

    if (completedStatuses.includes(this.status) && !this.completedAt) {
      this.completedAt = new Date();
    }

    if (!completedStatuses.includes(this.status) && this.completedAt) {
      this.completedAt = null;
    }
  }

  private validateStatusTransitions() {
    // no-op: enforced in TaskService
  }
}
