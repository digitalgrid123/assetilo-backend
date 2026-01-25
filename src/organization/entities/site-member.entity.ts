import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  BeforeInsert,
} from 'typeorm';
import { Site } from './site.entity';
import { User } from '../../auth/entities/user.entity';
import { Department } from '../../global-attributes/entities/department.entity';
import { randomBytes } from 'crypto';

export enum SiteMemberRole {
  SUPERADMIN = 'superadmin',
  SITE_ADMIN = 'site_admin',
  ASSET_OPERATOR = 'asset_operator',
  GENERAL_USER = 'general_user',
}

export enum InvitationStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PENDING = 'pending',
  REJECTED = 'rejected',
}

@Entity('site_members')
@Index(['siteId', 'email'], { unique: true })
export class SiteMember {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int', nullable: true })
  userId: number | null;

  @Column()
  siteId: number;

  @ManyToOne(() => Site, (site) => site.members, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'siteId' })
  site: Site;

  @ManyToOne(() => User, (user) => user.siteMembers, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column()
  email: string;

  // ✅ FIXED: Make invitationToken nullable and optional
  @Column({ type: 'varchar', nullable: true, unique: false })
  invitationToken: string | null;

  // ✅ FIXED: Make invitationTokenExpiry nullable and optional
  @Column({ type: 'timestamp', nullable: true })
  invitationTokenExpiry: Date | null;

  @Column({
    type: 'enum',
    enum: SiteMemberRole,
    default: SiteMemberRole.GENERAL_USER,
  })
  role: SiteMemberRole;

  @Column({
    type: 'enum',
    enum: InvitationStatus,
    default: InvitationStatus.PENDING,
  })
  status: InvitationStatus;

  @Column({ nullable: true })
  dateJoined?: Date;

  @Column({ nullable: true })
  departmentId?: number;

  @ManyToOne(() => Department, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'departmentId' })
  department?: Department;

  @Column({ nullable: true })
  invitedBy?: number;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'invitedBy' })
  inviter?: User;

  @Column({ nullable: true })
  invitationAcceptedAt?: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Auto-generate invitation token before insert (only for PENDING invitations)
  @BeforeInsert()
  generateInvitationToken() {
    // Only generate token if creating a new pending invitation
    if (!this.invitationToken && this.status === InvitationStatus.PENDING) {
      this.invitationToken = randomBytes(16).toString('hex');

      // Set expiry to 7 days from now if not set
      if (!this.invitationTokenExpiry) {
        const expiry = new Date();
        expiry.setDate(expiry.getDate() + 7);
        this.invitationTokenExpiry = expiry;
      }
    }
  }
}
