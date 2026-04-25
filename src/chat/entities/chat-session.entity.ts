import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Site } from '../../organization/entities/site.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { ChatMessage } from './chat-message.entity';
import { AgentAlert } from '../../insight/entities/agent-alert.entity';

@Entity('chat_sessions')
export class ChatSession {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  userId: number;

  @Column({ type: 'int', nullable: true })
  organizationId: number | null;

  @Column({ type: 'int', nullable: true })
  siteId: number | null;

  @Column({ type: 'int', nullable: true })
  alertId: number | null;

  @Column({ type: 'varchar', length: 255, default: 'New Chat', nullable: true })
  title: string | null;

  @Column({ type: 'text', nullable: true })
  lastMessage: string | null;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization | null;

  @ManyToOne(() => Site, { nullable: true })
  @JoinColumn({ name: 'siteId' })
  site: Site | null;

  @ManyToOne(() => AgentAlert, { nullable: true })
  @JoinColumn({ name: 'alertId' })
  alert: AgentAlert | null;

  @OneToMany(() => ChatMessage, (message) => message.session)
  messages: ChatMessage[];

  messageCount?: number;
}
