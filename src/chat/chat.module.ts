import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { ChatSession } from './entities/chat-session.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { Asset } from '../asset/entities/asset.entity';
import { Site } from '../organization/entities/site.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { Organization } from '../organization/entities/organization.entity';
import { Department } from '../global-attributes/entities/department.entity';
import { CacheModule } from '../cache/cache.module';
import { User } from '../auth/entities/user.entity';
import { OpenAIService } from '../shared/services/openai.service';
import { AgentAlert } from '../insight/entities/agent-alert.entity';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      ChatSession,
      ChatMessage,
      Asset,
      Site,
      SiteMember,
      User,
      Organization,
      Department,
      AgentAlert,
    ]),
    CacheModule,
  ],
  providers: [ChatService, OpenAIService],
  controllers: [ChatController],
  exports: [ChatService],
})
export class ChatModule {}
