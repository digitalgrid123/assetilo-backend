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
  DeleteSessionDto,
  GetSessionsDto,
  GetMessagesDto,
} from './dto/chat.dto';
import {
  MessageListResult,
  SessionListResult,
} from '../insight/types/chat-response.types';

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

  @Get('sessions')
  async getSessions(
    @Request() req: AuthRequest,
    @Query() dto: GetSessionsDto,
  ): Promise<SessionListResult> {
    const userId = this.getUserId(req);
    return this.chatService.getUserSessions(userId, dto);
  }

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
      updateDto.organizationId,
      updateDto.siteId,
    );
    return {
      message: 'Session updated successfully',
      session,
    };
  }

  @Delete('sessions/:sessionId')
  async deleteSession(
    @Request() req: AuthRequest,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Query() dto: DeleteSessionDto,
  ) {
    const userId = this.getUserId(req);
    await this.chatService.deleteSession(
      userId,
      sessionId,
      dto.organizationId,
      dto.siteId,
    );
    return {
      message: 'Session deleted successfully',
    };
  }

  @Post('sessions/:sessionId/messages')
  async sendMessage(
    @Request() req: AuthRequest,
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @Body() sendDto: SendMessageDto,
  ) {
    const userId = this.getUserId(req);
    const result = await this.chatService.sendMessage(
      userId,
      sessionId,
      sendDto,
    );

    return {
      message: 'Message sent successfully',
      userMessage: result.userMessage,
      assistantMessage: result.assistantMessage,
      data: result.assistantMessage,
    };
  }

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
