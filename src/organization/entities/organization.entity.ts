// src/organization/entities/organization.entity.ts
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Site } from './site.entity';
import { User } from '../../auth/entities/user.entity';

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ unique: true })
  slug: string;

  @Column({ nullable: true })
  logo: string;

  @Column({ nullable: true })
  url: string;

  // Foreign key to User (creator/superadmin)
  @Column()
  createdBy: number;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'createdBy' })
  creator: User;

  // Address fields
  @Column({ nullable: true })
  country: string;

  @Column({ nullable: true })
  state: string;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true })
  street: string;

  @Column({ nullable: true })
  postalCode: string;

  // Settings
  @Column({ default: 'assetilo.net' })
  domain: string;

  @Column({ default: 'NGN' })
  currency: string;

  @Column({ default: '₦' })
  currencySymbol: string;

  @Column({ default: 'WAT' })
  timezone: string;

  @Column({ default: 'UTC/GMT +1' })
  timezoneOffset: string;

  @Column({ default: 'MM/dd/yyyy' })
  dateFormat: string;

  @Column({ default: 'January' })
  financialYearStart: string;

  // One organization has many sites
  @OneToMany(() => Site, (site) => site.organization, { cascade: true })
  sites: Site[];

  // Many-to-many: Organization has many users (members)
  @ManyToMany(() => User, (user) => user.organizations)
  users: User[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
