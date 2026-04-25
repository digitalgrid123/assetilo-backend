import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Site } from '../../organization/entities/site.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { AgentType } from './agent-alert.entity';

@Entity('agent_configurations')
@Unique(['agentType', 'siteId', 'organizationId'])
export class AgentConfiguration {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'enum', enum: AgentType })
  agentType: AgentType;

  @Column({ type: 'int', nullable: true })
  siteId: number | null;

  @ManyToOne(() => Site, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'siteId' })
  site: Site | null;

  @Column({ type: 'int', nullable: true })
  organizationId: number | null;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization | null;

  @Column({ default: false })
  isEnabled: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'int', nullable: true })
  lastModifiedBy: number | null;

  @Column({ type: 'text', nullable: true })
  lastModifiedNote: string | null;
}
