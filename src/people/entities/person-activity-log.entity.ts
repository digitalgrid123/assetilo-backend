import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';

export enum PersonActivityType {
  LOGIN = 'LOGIN',
  LOGOUT = 'LOGOUT',
  ASSET_ASSIGNED = 'ASSET_ASSIGNED',
  ASSET_UNASSIGNED = 'ASSET_UNASSIGNED',
  ASSET_MAINTAINED = 'ASSET_MAINTAINED',
  TASK_CREATED = 'TASK_CREATED',
  TASK_COMPLETED = 'TASK_COMPLETED',
  TASK_OVERDUE = 'TASK_OVERDUE',
  PROFILE_UPDATED = 'PROFILE_UPDATED',
  DEPARTMENT_CHANGED = 'DEPARTMENT_CHANGED',
  ROLE_CHANGED = 'ROLE_CHANGED',
  DOCUMENT_ADDED = 'DOCUMENT_ADDED',
  DOCUMENT_REMOVED = 'DOCUMENT_REMOVED',
  NOTE_ADDED = 'NOTE_ADDED',
  NOTE_UPDATED = 'NOTE_UPDATED',
}

@Entity('person_activity_logs')
@Index(['userId', 'createdAt'])
@Index(['siteId', 'createdAt'])
@Index(['actionType'])
export class PersonActivityLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column()
  siteId: number;

  @Column({ type: 'varchar', length: 100 })
  actionType: PersonActivityType;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  oldValue: string | null;

  @Column({ type: 'text', nullable: true })
  newValue: string | null;

  @Column({ nullable: true })
  performedBy?: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'performedBy' })
  performer?: User;

  @CreateDateColumn()
  createdAt: Date;
}
