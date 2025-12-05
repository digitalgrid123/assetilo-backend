// src/organization/entities/site-member.entity.ts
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

  @Column({ unique: true })
  invitationToken: string;

  @Column({ type: 'timestamp', nullable: true })
  invitationTokenExpiry?: Date;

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

  // Auto-generate invitation token before insert
  @BeforeInsert()
  generateInvitationToken() {
    if (!this.invitationToken) {
      this.invitationToken = randomBytes(16).toString('hex');
    }

    // Set expiry to 7 days from now if not set
    if (!this.invitationTokenExpiry) {
      const expiry = new Date();
      expiry.setDate(expiry.getDate() + 7);
      this.invitationTokenExpiry = expiry;
    }
  }
}
