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
import { Asset } from './asset.entity';
import { User } from '../../auth/entities/user.entity';

export enum IssueStatus {
  REPORTED = 'REPORTED',
  ASSIGNED = 'ASSIGNED',
  ON_HOLD = 'ON_HOLD',
  RESOLVED = 'RESOLVED',
}

@Entity('asset_issues')
@Index(['assetId', 'createdAt'])
@Index(['status'])
@Index(['reportedDate'])
export class AssetIssue {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'json', nullable: true })
  imagePaths: string[] | null; // Store array of file paths
  // Example: ["/uploads/issues/issue-uuid1.jpg", "/uploads/issues/issue-uuid2.png"]

  @Column({ type: 'date' })
  reportedDate: Date;

  @Column({ type: 'varchar', length: 50, default: IssueStatus.REPORTED })
  status: IssueStatus;

  @Column()
  assetId: number;

  @ManyToOne(() => Asset, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assetId' })
  asset: Asset;

  @Column()
  reportedBy: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reportedBy' })
  reporter: User;

  @Column({ nullable: true })
  maintainedBy: number | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'maintainedBy' })
  maintainer: User | null;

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
}
