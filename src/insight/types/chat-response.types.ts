import { ChatMessage } from '../../chat/entities/chat-message.entity';
import { ChatSession } from '../../chat/entities/chat-session.entity';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface SessionListResult {
  sessions: (ChatSession & { messageCount: number })[];
  pagination: PaginationMeta;
}

export interface MessageListResult {
  messages: ChatMessage[];
  pagination: PaginationMeta;
}
