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
import { ChatMessage } from './chat-message.entity';

@Entity('chat_sessions')
export class ChatSession {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Column({ nullable: true }) // ← CHANGED: Make nullable for global chat
  siteId: number | null;

  @Column({ length: 255, default: 'New Chat' })
  title: string;

  @Column({ type: 'text', nullable: true })
  lastMessage: string;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => Site, { nullable: true }) // ← CHANGED: Make nullable
  @JoinColumn({ name: 'siteId' })
  site: Site | null;

  @OneToMany(() => ChatMessage, (message) => message.session)
  messages: ChatMessage[];

  // Computed fields (not stored in DB)
  messageCount?: number;
}
