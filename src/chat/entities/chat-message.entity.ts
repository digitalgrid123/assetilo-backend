import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ChatSession } from './chat-session.entity';

export enum MessageRole {
  USER = 'user',
  ASSISTANT = 'assistant',
  SYSTEM = 'system',
}

export enum ResponseMode {
  DATABASE = 'database',
  NOT_FOUND = 'not_found',
  DEFINITION = 'definition',
  AGGREGATE = 'aggregate',
  GENERAL = 'general',
  ERROR = 'error',
}

@Entity('chat_messages')
export class ChatMessage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  sessionId: number;

  @Column({
    type: 'enum',
    enum: MessageRole,
    default: MessageRole.USER,
  })
  role: MessageRole;

  @Column({ type: 'text' })
  content: string;

  @Column({
    type: 'enum',
    enum: ResponseMode,
    nullable: true,
  })
  mode: ResponseMode;

  @Column({ type: 'json', nullable: true })
  metadata: {
    assetId?: number;
    assetName?: string;
    questionType?: string;
    tokensUsed?: number;
    responseTime?: number;
    error?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  // Relations
  @ManyToOne(() => ChatSession, (session) => session.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sessionId' })
  session: ChatSession;
}
