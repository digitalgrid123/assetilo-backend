import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseIntPipe,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ChatService } from './chat.service';
import {
  CreateChatSessionDto,
  SendMessageDto,
  UpdateSessionDto,
  GetSessionsDto,
  GetMessagesDto,
} from './dto/chat.dto';
import {
  MessageListResult,
  SessionListResult,
} from '../insight/types/chat-response.types';

// FIX (TS4053): Import the shared response types from their own file rather
// than from chat.service. When a public method's return type is declared
// inline inside a service, the compiler cannot "name" that type from the
// controller's compilation context and emits TS4053. Importing from the
// dedicated types file gives the compiler a stable, nameable declaration.

interface AuthRequest {
  user: {
    sub?: number;
    id?: number;
    userId?: number;
  };
}

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  private getUserId(req: AuthRequest): number {
    const userId = req.user?.userId || req.user?.sub || req.user?.id;
    if (!userId || typeof userId !== 'number') {
      throw new BadRequestException('User ID not found in JWT token');
    }
    return userId;
  }

  /**
   * Create new chat session
   * POST /chat/sessions
   */
  @Post('sessions')
  async createSession(
    @Request() req: AuthRequest,
    @Body() createDto: CreateChatSessionDto,
  ) {
    const userId = this.getUserId(req);
    const session = await this.chatService.createSession(userId, createDto);
    return {
      message: 'Chat session created successfully',
      session,
    };
  }

  /**
   * Get user's chat sessions
   * GET /chat/sessions?siteId=1&page=1&limit=10&search=query
   *
   * FIX (TS4053): Return type is now `Promise<SessionListResult>` using the
   * shared import — the compiler can resolve this name without issues.
   */
  @Get('sessions')
  async getSessions(
    @Request() req: AuthRequest,
    @Query() dto: GetSessionsDto,
  ): Promise<SessionListResult> {
    const userId = this.getUserId(req);
    return this.chatService.getUserSessions(userId, dto);
  }

  /**
   * Update session (e.g., rename)
   * PATCH /chat/sessions/:sessionId
   */
  @Patch('sessions/:sessionId')
  async updateSession(
    @Request() req: AuthRequest,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Body() updateDto: UpdateSessionDto,
  ) {
    const userId = this.getUserId(req);
    const session = await this.chatService.updateSession(
      userId,
      sessionId,
      updateDto,
    );
    return {
      message: 'Session updated successfully',
      session,
    };
  }

  /**
   * Delete session
   * DELETE /chat/sessions/:sessionId
   */
  @Delete('sessions/:sessionId')
  async deleteSession(
    @Request() req: AuthRequest,
    @Param('sessionId', ParseIntPipe) sessionId: number,
  ) {
    const userId = this.getUserId(req);
    await this.chatService.deleteSession(userId, sessionId);
    return {
      message: 'Session deleted successfully',
    };
  }

  /**
   * Send message in a session
   * POST /chat/sessions/:sessionId/messages
   */
  @Post('sessions/:sessionId/messages')
  async sendMessage(
    @Request() req: AuthRequest,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Body() sendDto: SendMessageDto,
  ) {
    const userId = this.getUserId(req);
    const message = await this.chatService.sendMessage(
      userId,
      sessionId,
      sendDto,
    );
    return {
      message: 'Message sent successfully',
      data: message,
    };
  }

  /**
   * Get messages in a session
   * GET /chat/sessions/:sessionId/messages?page=1&limit=50
   */
  @Get('sessions/:sessionId/messages')
  async getMessages(
    @Request() req: AuthRequest,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Query() dto: GetMessagesDto,
  ): Promise<MessageListResult> {
    const userId = this.getUserId(req);
    return this.chatService.getMessages(userId, sessionId, dto);
  }
}
