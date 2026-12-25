import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import OpenAI from 'openai';
import { ChatSession } from './entities/chat-session.entity';
import {
  ChatMessage,
  MessageRole,
  ResponseMode,
} from './entities/chat-message.entity';
import { Asset } from '../asset/entities/asset.entity';
import { Site } from '../organization/entities/site.entity';
import {
  SiteMember,
  InvitationStatus,
} from '../organization/entities/site-member.entity';
import { Organization } from '../organization/entities/organization.entity';
import { Department } from '../global-attributes/entities/department.entity';
import { CacheService } from '../cache/cache.service';
import {
  CHAT_CACHE_KEYS,
  RATE_LIMIT_KEYS,
} from '../shared/constants/cache-keys.constant';
import {
  PAGINATION,
  CACHE_TTL,
  RATE_LIMIT,
} from '../shared/constants/app.constant';
import { InputSanitizer } from './utils/input-sanitizer.util';

import {
  QuestionClassifier,
  QuestionType,
} from './utils/question-classifier.util';
import {
  EnhancedQuestionClassifier,
  QuestionPrimitive,
  QuestionIntent,
} from './utils/enhanced-question-classifier.util';

import { AssetPromptData } from './utils/prompt-builder.util';
import { EnhancedPromptBuilder } from './utils/enhanced-prompt-builder.util';

import {
  CreateChatSessionDto,
  SendMessageDto,
  UpdateSessionDto,
  GetSessionsDto,
  GetMessagesDto,
} from './dto/chat.dto';
import { User } from '../auth/entities/user.entity';
import { AgentAlert } from '../insight/entities/agent-alert.entity';

import {
  MessageListResult,
  SessionListResult,
} from '../insight/types/chat-response.types';
import { OpenAIService } from '../shared/services/openai.service';

/** Internal error markers for AI being unusable (no key, bad key, no credit). */
const AI_NOT_CONFIGURED = 'AI_NOT_CONFIGURED';
const AI_QUOTA_EXCEEDED = 'AI_QUOTA_EXCEEDED';
import { AmbiguousAssetError } from './errors/ambiguous-asset.error';

const CHAT_DEFAULTS = {
  CONVERSATION_HISTORY_PAIRS: 10,
  MAX_TOKENS: 2000,
  TIMEOUT_MS: 30_000,
  RATE_LIMIT_PER_HOUR: 60,
  OPENAI_MODEL: 'gpt-4o',
  OPENAI_TEMPERATURE: 0.7,
  APP_NAME: 'Assetilo AI Virtual COO',
  ASSET_LIMIT: 50,
  GLOBAL_ASSET_LIMIT: 100,
  SESSION_CONTEXT_TTL: 1800,
  LIST_CACHE_TTL: 300,
  CIRCUIT_BREAKER_THRESHOLD: 5,
  CIRCUIT_BREAKER_TIMEOUT: 60000,
} as const;

const RESPONSE_CACHE_TTL = {
  SESSION_DEDUP: 300,
  ASSET_RESPONSE: 600,
} as const;

const STATIC_GREETING_RESPONSES = [
  `Hi there! I'm your Assetilo AI assistant. I can help you with:\n- Asset health status and condition\n- Compliance and maintenance information\n- Department or people assignments\n- Overall asset summaries and insights\n\nYou can ask in your own words (for example, what needs attention today, overdue work, cross-site issues, costs, or compliance risk).\n\nWhat would you like to know?`,

  `Hello! I'm here to help you manage and explore your assets with Assetilo. You can ask me about asset health, compliance status, maintenance schedules, or people and department assignments.\n\nTry things like: compare site performance, what might fail soon, or repair vs replace for an asset.\n\nWhat can I help you with today?`,

  `Hey! I'm your Assetilo AI assistant. Feel free to ask about any asset by name or tag ID, or ask for a summary of your site's assets — short questions and paraphrases are fine.\n\nHow can I help?`,
];

interface MessageCountRow {
  sessionId: number;
  count: string;
}

export interface SendMessageResult {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
}

interface OpenAIErrorShape extends Error {
  status?: number;
  code?: string;
}

function isOpenAIError(err: unknown): err is OpenAIErrorShape {
  return err instanceof Error;
}

function fingerprint(text: string): string {
  return crypto
    .createHash('sha256')
    .update(text.trim().toLowerCase())
    .digest('hex')
    .slice(0, 16);
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly maxTokens: number;
  private readonly timeout: number;
  private readonly rateLimitPerHour: number;
  private readonly openaiModel: string;
  private readonly openaiTemperature: number;
  private readonly appName: string;
  private readonly chatAssetLimit: number;
  private readonly chatGlobalAssetLimit: number;
  private readonly sessionContextTtl: number;
  private circuitBreakerFailures = 0;
  private circuitBreakerOpenUntil = 0;

  constructor(
    @InjectRepository(ChatSession)
    private sessionRepository: Repository<ChatSession>,
    @InjectRepository(ChatMessage)
    private messageRepository: Repository<ChatMessage>,
    @InjectRepository(Asset)
    private assetRepository: Repository<Asset>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
    @InjectRepository(AgentAlert)
    private alertRepository: Repository<AgentAlert>,
    private cacheService: CacheService,
    private configService: ConfigService,
    private openaiService: OpenAIService,
  ) {
    this.maxTokens = parseInt(
      this.configService.get<string>(
        'CHAT_MAX_TOKENS',
        String(CHAT_DEFAULTS.MAX_TOKENS),
      ),
      10,
    );
    this.timeout = this.configService.get<number>(
      'CHAT_TIMEOUT_MS',
      CHAT_DEFAULTS.TIMEOUT_MS,
    );
    this.rateLimitPerHour = this.configService.get<number>(
      'CHAT_RATE_LIMIT_PER_HOUR',
      RATE_LIMIT.CHAT_PER_HOUR,
    );
    this.openaiModel = this.configService.get<string>(
      'OPENAI_MODEL',
      CHAT_DEFAULTS.OPENAI_MODEL,
    );
    this.openaiTemperature = this.configService.get<number>(
      'OPENAI_TEMPERATURE',
      CHAT_DEFAULTS.OPENAI_TEMPERATURE,
    );
    this.appName = this.configService.get<string>(
      'CHAT_APP_NAME',
      CHAT_DEFAULTS.APP_NAME,
    );
    this.chatAssetLimit = this.configService.get<number>(
      'CHAT_ASSET_LIMIT',
      CHAT_DEFAULTS.ASSET_LIMIT,
    );
    this.chatGlobalAssetLimit = this.configService.get<number>(
      'CHAT_GLOBAL_ASSET_LIMIT',
      CHAT_DEFAULTS.GLOBAL_ASSET_LIMIT,
    );
    this.sessionContextTtl = this.configService.get<number>(
      'CHAT_SESSION_CONTEXT_TTL',
      CHAT_DEFAULTS.SESSION_CONTEXT_TTL,
    );

    this.logger.log(
      `ChatService initialized (model: ${this.openaiModel}, maxTokens: ${this.maxTokens})`,
    );
  }

  private getStaticGreetingResponse(alertContext?: string): string {
    if (alertContext) {
      return `I have context about this alert. ${alertContext}\n\nHow can I help you with this alert?`;
    }
    const idx = Math.floor(Math.random() * STATIC_GREETING_RESPONSES.length);
    return STATIC_GREETING_RESPONSES[idx];
  }

  private sessionDedupKey(sessionId: number, question: string): string {
    return `chat:dedup:session:${sessionId}:${fingerprint(question)}`;
  }

  private assetResponseKey(assetTagId: string, question: string): string {
    return `chat:asset:response:${assetTagId}:${fingerprint(question)}`;
  }

  async createSession(
    userId: number,
    createDto: CreateChatSessionDto,
  ): Promise<ChatSession> {
    if (createDto.siteId) {
      await this.checkUserAccess(userId, createDto.siteId);
    }

    let title = createDto.title;
    if (!title) {
      if (createDto.alertId) {
        title = `Alert #${createDto.alertId} Discussion`;
      } else if (createDto.siteId) {
        const site = await this.siteRepository.findOne({
          where: { id: createDto.siteId },
          select: ['name'],
        });
        title = `Chat - ${site?.name ?? 'Site'}`;
      } else {
        title = 'Global Chat';
      }
    }

    const now = new Date();
    const session = this.sessionRepository.create({
      userId,
      organizationId: createDto.organizationId ?? null,
      siteId: createDto.siteId ?? null,
      alertId: createDto.alertId ?? null,
      title,
      createdAt: now,
      updatedAt: now,
    });

    const saved = await this.sessionRepository.save(session);

    if (saved.siteId || saved.alertId) {
      const sessionWithRelations = await this.sessionRepository.findOne({
        where: { id: saved.id },
        relations: ['site'],
      });
      if (sessionWithRelations) {
        await this.invalidateSessionListCache(userId);
        return sessionWithRelations;
      }
    }

    await this.invalidateSessionListCache(userId);
    return saved;
  }

  async getUserSessions(
    userId: number,
    dto: GetSessionsDto,
  ): Promise<SessionListResult> {
    if (dto.siteId) {
      await this.checkUserAccess(userId, dto.siteId);
    }

    const page = dto.page ?? PAGINATION.DEFAULT_PAGE;
    const limit = Math.min(
      dto.limit ?? PAGINATION.DEFAULT_LIMIT,
      PAGINATION.MAX_LIMIT,
    );
    const cacheKey = CHAT_CACHE_KEYS.SESSION_LIST(
      userId,
      dto.organizationId ?? 0,
      dto.siteId ?? 0,
      page,
      limit,
    );

    const cached = await this.cacheService.get<SessionListResult>(cacheKey);
    if (cached?.sessions) return cached;

    const skip = (page - 1) * limit;

    let query = this.sessionRepository
      .createQueryBuilder('session')
      .leftJoinAndSelect('session.site', 'site')
      .where('session.userId = :userId', { userId })
      .andWhere('session.isActive = :isActive', { isActive: true });

    if (dto.organizationId) {
      query = query.andWhere('session.organizationId = :organizationId', {
        organizationId: dto.organizationId,
      });
    } else {
      // Strict isolation: only return global sessions (organizationId IS NULL)
      // when specifically requested without an organization context
      query = query.andWhere('session.organizationId IS NULL');
    }

    if (dto.siteId) {
      query = query.andWhere('session.siteId = :siteId', {
        siteId: dto.siteId,
      });
    }

    if (dto.search) {
      query = query.andWhere('session.title LIKE :search', {
        search: `%${dto.search}%`,
      });
    }

    const [sessions, total] = await query
      .orderBy('session.updatedAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const sessionIds = sessions.map((s) => s.id);
    const messageCounts =
      sessionIds.length > 0
        ? await this.messageRepository
            .createQueryBuilder('msg')
            .select('msg.sessionId', 'sessionId')
            .addSelect('COUNT(msg.id)', 'count')
            .where('msg.sessionId IN (:...ids)', { ids: sessionIds })
            .groupBy('msg.sessionId')
            .getRawMany<MessageCountRow>()
        : [];

    const countMap = new Map<number, number>(
      messageCounts.map((r) => [r.sessionId, parseInt(r.count, 10)]),
    );

    const sessionsWithCount = sessions.map((session) => ({
      ...session,
      messageCount: countMap.get(session.id) ?? 0,
    }));

    const totalPages = Math.ceil(total / limit);
    const result: SessionListResult = {
      sessions: sessionsWithCount,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, result, CHAT_DEFAULTS.LIST_CACHE_TTL);
    return result;
  }

  async updateSession(
    userId: number,
    sessionId: number,
    updateDto: UpdateSessionDto,
    organizationId?: number,
    siteId?: number,
  ): Promise<ChatSession> {
    const session = await this.getSessionWithAccess(
      userId,
      sessionId,
      organizationId,
      siteId,
    );
    if (updateDto.title) {
      session.title = updateDto.title.substring(0, 255);
    }
    const updated = await this.sessionRepository.save(session);
    await this.invalidateSessionCaches(userId, session.siteId, sessionId);
    return updated;
  }

  async deleteSession(
    userId: number,
    sessionId: number,
    organizationId?: number,
    siteId?: number,
  ): Promise<void> {
    const session = await this.getSessionWithAccess(
      userId,
      sessionId,
      organizationId,
      siteId,
    );
    session.isActive = false;
    await this.sessionRepository.save(session);
    await this.invalidateSessionCaches(userId, session.siteId, sessionId);
  }

  async sendMessage(
    userId: number,
    sessionId: number,
    sendDto: SendMessageDto,
  ): Promise<SendMessageResult> {
    const session = await this.getSessionWithAccess(
      userId,
      sessionId,
      sendDto.organizationId,
      sendDto.siteId,
    );
    await this.checkRateLimit(userId);

    // Store alertId in session if provided and not already set
    if (sendDto.alertId && !session.alertId) {
      session.alertId = sendDto.alertId;
      await this.sessionRepository.save(session);
    }

    if (InputSanitizer.isSuspicious(sendDto.content)) {
      this.logger.warn(
        `Suspicious/injection input from user ${userId}: ${sendDto.content.substring(0, 100)}`,
      );
      throw new BadRequestException(
        'Your message contains patterns that cannot be processed. Please rephrase your question.',
      );
    }

    const sanitizedContent = InputSanitizer.sanitize(sendDto.content);
    if (!sanitizedContent)
      throw new BadRequestException('Invalid message content');

    const userMessage = await this.saveMessage(
      sessionId,
      MessageRole.USER,
      sanitizedContent,
    );

    try {
      const history = await this.getRecentHistory(sessionId);
      const response = await this.processQuestion(
        userId,
        session.siteId,
        session.organizationId,
        sanitizedContent,
        history,
        sessionId,
        session.alertId,
      );

      const assistantMessage = await this.saveMessage(
        sessionId,
        MessageRole.ASSISTANT,
        response.content,
        response.mode,
      );

      session.lastMessage = response.content?.substring(0, 255) ?? '';
      session.updatedAt = new Date();
      await this.sessionRepository.save(session);

      if (
        !session.title ||
        session.title === 'New Chat' ||
        session.title === 'Global Chat' ||
        session.title.startsWith('Chat -')
      ) {
        this.autoGenerateTitle(session.id, sanitizedContent).catch((err) => {
          this.logger.warn(
            `Failed to auto-generate title for session ${session.id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        });
      }

      await this.invalidateSessionCaches(userId, session.siteId, sessionId);

      return { userMessage, assistantMessage };
    } catch (error) {
      const assistantMessage = await this.saveMessage(
        sessionId,
        MessageRole.ASSISTANT,
        this.getErrorMessage(error),
      );
      this.logger.error(
        `Error processing message for session ${sessionId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return { userMessage, assistantMessage };
    }
  }

  async getMessages(
    userId: number,
    sessionId: number,
    dto: GetMessagesDto,
  ): Promise<MessageListResult> {
    await this.getSessionWithAccess(
      userId,
      sessionId,
      dto.organizationId,
      dto.siteId,
    );

    const page = dto.page ?? PAGINATION.DEFAULT_PAGE;
    const limit = Math.min(
      dto.limit ?? PAGINATION.DEFAULT_LIMIT,
      PAGINATION.MAX_LIMIT,
    );
    const cacheKey = CHAT_CACHE_KEYS.MESSAGE_LIST(
      sessionId,
      dto.organizationId ?? 0,
      dto.siteId ?? 0,
      page,
      limit,
    );

    const cached = await this.cacheService.get<MessageListResult>(cacheKey);
    if (cached?.messages) return cached;

    const skip = (page - 1) * limit;
    const [messages, total] = await this.messageRepository.findAndCount({
      where: { sessionId },
      order: { createdAt: 'ASC' },
      skip,
      take: limit,
    });

    const totalPages = Math.ceil(total / limit);
    const result: MessageListResult = {
      messages,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, result, CACHE_TTL.SHORT);
    return result;
  }

  async clearAllChatData(): Promise<{ message: string }> {
    this.logger.log(
      'Clearing all chat sessions, messages, and agent alerts...',
    );

    try {
      // Use QueryBuilder for deletion to avoid TRUNCATE foreign key constraint issues
      // and TypeORM's "Empty criteria" restriction on repository.delete({})

      // 1. Delete all messages first (child of sessions)
      await this.messageRepository
        .createQueryBuilder()
        .delete()
        .from(ChatMessage)
        .execute();

      // 2. Delete all sessions
      await this.sessionRepository
        .createQueryBuilder()
        .delete()
        .from(ChatSession)
        .execute();

      // 3. Delete all agent alerts
      await this.alertRepository
        .createQueryBuilder()
        .delete()
        .from(AgentAlert)
        .execute();

      // Clear all related caches
      await this.cacheService.flushAll();

      this.logger.log('Chat and agent data cleared successfully');

      return {
        message:
          'All chat sessions, history, and agent alerts have been deleted, and cache flushed',
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to clear chat data: ${errorMessage}`);
      throw new Error(`Failed to clear chat data: ${errorMessage}`, {
        cause: error,
      });
    }
  }

  private async processQuestion(
    userId: number,
    siteId: number | null,
    organizationId: number | null,
    question: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    sessionId: number,
    alertId?: number | null,
  ): Promise<{
    content: string;
    mode: ResponseMode;
    assetId?: number;
    assetName?: string;
    questionType?: string;
    tokensUsed?: number;
  }> {
    const questionIntent: QuestionIntent =
      EnhancedQuestionClassifier.classifyWithIntent(question);
    const questionType = questionIntent.type;
    const primitive = questionIntent.primitive;
    const userPersona = questionIntent.userPersona;

    this.logger.debug(
      `Enhanced Classification: Type=${questionType}, Primitive=${primitive}, Persona=${userPersona || 'none'}, Confidence=${questionIntent.confidence.toFixed(2)}`,
    );

    // Build alert context if we have an alertId
    let alertContext = '';
    if (alertId) {
      try {
        const alert = await this.alertRepository.findOne({
          where: { id: alertId },
          relations: ['site'],
        });
        if (alert) {
          let tasksInfo = '';
          if (alert.metadata?.tasks && alert.metadata.tasks.length > 0) {
            tasksInfo = `\nTasks:\n${alert.metadata.tasks
              .map(
                (t: {
                  title: string;
                  info: string;
                  assignee?: string;
                  status: string;
                }) =>
                  `- ${t.title}: ${t.info}${t.assignee ? ` (Assigned to: ${t.assignee})` : ''} [${t.status}]`,
              )
              .join('\n')}`;
          }

          alertContext = `[ALERT CONTEXT - ID #${alert.id}]
Agent Type: ${alert.agentType}
Site: ${alert.site?.name || 'N/A'}
Status: ${alert.status}
Created: ${new Date(alert.createdAt).toLocaleString()}
Message: ${alert.message}
AI Analysis: ${alert.aiAnalysis || 'N/A'}
Action Required: ${alert.actionRequired || 'N/A'}${tasksInfo}
[/ALERT CONTEXT]`;
        }
      } catch (err) {
        this.logger.warn(
          `Failed to fetch alert ${alertId} for context: ${err}`,
        );
      }
    }

    if (questionType === QuestionType.GREETING) {
      this.logger.debug(`[CACHE] Greeting — static response, no OpenAI call`);
      return {
        content: this.getStaticGreetingResponse(alertContext),
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.GREETING,
        tokensUsed: 0,
      };
    }

    // Prepend alert context to question for OpenAI calls
    if (alertContext) {
      question = `${alertContext}\n\nUser question: ${question}`;
    }

    if (questionType === QuestionType.WRITE_INTENT) {
      return {
        content:
          'I cannot modify asset data directly. Please use the asset management interface to make changes.',
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.WRITE_INTENT,
        tokensUsed: 0,
      };
    }

    const dedupKey = this.sessionDedupKey(sessionId, question);
    const dedupCached = await this.cacheService.get<string>(dedupKey);
    if (dedupCached && dedupCached !== 'PROCESSING') {
      this.logger.debug(
        `[CACHE HIT] Session dedup for session ${sessionId}: "${question.slice(0, 60)}"`,
      );
      return {
        content: dedupCached,
        mode: ResponseMode.GENERAL,
        questionType,
        tokensUsed: 0,
      };
    }

    await this.cacheService.set(dedupKey, 'PROCESSING', 30);

    const contextCacheKey = siteId
      ? `chat:ctx:site:${siteId}`
      : organizationId
        ? `chat:ctx:org:${organizationId}`
        : `chat:ctx:user:${userId}:org`;

    const cachedContextName =
      await this.cacheService.get<string>(contextCacheKey);

    let contextName: string;
    if (cachedContextName) {
      contextName = cachedContextName;
    } else if (siteId) {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        select: ['name'],
      });
      contextName = site?.name ?? 'this site';
      await this.cacheService.set(
        contextCacheKey,
        contextName,
        CHAT_DEFAULTS.SESSION_CONTEXT_TTL,
      );
    } else if (organizationId) {
      const org = await this.organizationRepository.findOne({
        where: { id: organizationId },
        select: ['name'],
      });
      contextName = org?.name ?? 'your organization';
      await this.cacheService.set(
        contextCacheKey,
        contextName,
        CHAT_DEFAULTS.SESSION_CONTEXT_TTL,
      );
    } else {
      contextName = 'Global Context';
      await this.cacheService.set(
        contextCacheKey,
        contextName,
        CHAT_DEFAULTS.SESSION_CONTEXT_TTL,
      );
    }

    const result = await this.routeQuestion(
      questionType,
      primitive,
      userPersona,
      userId,
      siteId,
      organizationId,
      contextName,
      question,
      history,
    );

    if (result.mode !== ResponseMode.NOT_FOUND) {
      await this.cacheService.set(
        dedupKey,
        result.content,
        RESPONSE_CACHE_TTL.SESSION_DEDUP,
      );
    }

    return result;
  }

  private async routeQuestion(
    questionType: QuestionType,
    primitive: QuestionPrimitive,
    userPersona: string | undefined,
    userId: number,
    siteId: number | null,
    organizationId: number | null,
    contextName: string,
    question: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
  ): Promise<{
    content: string;
    mode: ResponseMode;
    assetId?: number;
    assetName?: string;
    questionType?: string;
    tokensUsed?: number;
  }> {
    if (questionType === QuestionType.DEFINITION) {
      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.DEFINITION,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          primitive,
          userPersona,
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.DEFINITION,
        questionType,
        tokensUsed: response.tokensUsed,
      };
    }

    // SITE QUERY
    if (questionType === QuestionType.SITE_QUERY) {
      const isCountQuery =
        /\b(how many|count of|total number of|number of)\b/i.test(question);

      if (siteId && !isCountQuery) {
        return {
          content: `Yes — you're currently chatting in **${contextName}**. If you want, I can also list your other accessible sites (switch to Global Chat).`,
          mode: ResponseMode.GENERAL,
          questionType,
          tokensUsed: 0,
        };
      }

      const memberships = await this.siteMemberRepository.find({
        where: {
          userId,
          status: InvitationStatus.ACTIVE,
          ...(organizationId ? { site: { organizationId } } : {}),
        },
        select: ['siteId'],
      });
      const siteIds = memberships.map((m) => m.siteId);

      if (isCountQuery) {
        const totalSites = siteIds.length;
        const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
          primitive,
          QuestionType.SITE_QUERY,
          {
            siteName: contextName,
            appName: this.appName,
            isGlobal: siteId === null,
            primitive,
            userPersona,
            aggregateContext: `User is asking for the count of sites. 
            Total sites user can access: ${totalSites}.
            Current context: ${siteId ? `Site ${contextName}` : 'Global'}.`,
          },
        );
        const response = await this.callOpenAI(systemPrompt, question, history);
        return {
          content: response.content,
          mode: ResponseMode.GENERAL,
          questionType,
          tokensUsed: response.tokensUsed,
        };
      }

      if (siteIds.length === 0) {
        const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
          primitive,
          QuestionType.SITE_QUERY,
          {
            siteName: contextName,
            appName: this.appName,
            isGlobal: siteId === null,
            primitive,
            userPersona,
            knowledgeFallback: true,
            dataGapReason: 'no_site_memberships_for_user',
            aggregateContext: `The user asked about sites or locations they can access, but they have no active site memberships in the database.`,
          },
        );
        const response = await this.callOpenAI(systemPrompt, question, history);
        return {
          content: response.content,
          mode: ResponseMode.GENERAL,
          questionType,
          tokensUsed: response.tokensUsed,
        };
      }

      const sites = await this.siteRepository.find({
        where: { id: In(siteIds) },
        select: ['id', 'name', 'systemCode'],
        take: 50,
      });

      const siteList =
        sites.length > 0
          ? sites.map((s) => `- ${s.name} (${s.systemCode})`).join('\n')
          : '- (no sites found)';

      return {
        content: `Yes — here are the sites you can access right now:\n${siteList}\n\nIf you want to work in one site, start a chat for that site (or tell me which one).`,
        mode: ResponseMode.GENERAL,
        questionType,
        tokensUsed: 0,
      };
    }

    // ORDINAL QUERIES
    const ordinalMatch = question.match(
      /\b(first|last|latest|newest|oldest)\s+asset\s+(?:in|at)\s+(?:the\s+)?(.+?)(?:[?.!,]|$)/i,
    );
    if (ordinalMatch?.[2]) {
      const type = ordinalMatch[1].toLowerCase();
      const siteQuery = ordinalMatch[2].trim();

      let resolvedSiteId: number | null;
      let resolvedSiteName: string | null;

      if (siteId) {
        resolvedSiteId = siteId;
        resolvedSiteName = contextName;
      } else {
        const memberships = await this.siteMemberRepository.find({
          where: {
            userId,
            status: InvitationStatus.ACTIVE,
            site: { organizationId: organizationId ?? -1 },
          },
          select: ['siteId'],
        });
        const siteIds = memberships.map((m) => m.siteId);
        if (siteIds.length === 0) {
          const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
            primitive,
            QuestionType.SITE_QUERY,
            {
              siteName: contextName,
              appName: this.appName,
              isGlobal: true,
              primitive,
              userPersona,
              knowledgeFallback: true,
              dataGapReason: 'no_site_memberships_ordinal_resolution',
              aggregateContext: `Ordinal asset question referenced site "${siteQuery}" but user has no site memberships.`,
            },
          );
          const response = await this.callOpenAI(
            systemPrompt,
            question,
            history,
          );
          return {
            content: response.content,
            mode: ResponseMode.GENERAL,
            questionType,
            tokensUsed: response.tokensUsed,
          };
        }

        const sites = await this.siteRepository.find({
          where: { id: In(siteIds) },
          select: ['id', 'name', 'systemCode'],
          take: 50,
        });

        const normalizedQuery = siteQuery.toLowerCase();
        const matches = sites.filter((s) => {
          const n = (s.name ?? '').toLowerCase();
          const code = (s.systemCode ?? '').toLowerCase();
          return (
            n === normalizedQuery ||
            code === normalizedQuery ||
            n.includes(normalizedQuery) ||
            normalizedQuery.includes(n)
          );
        });

        if (matches.length === 0) {
          const siteList = sites
            .map((s) => `- ${s.name} (${s.systemCode})`)
            .join('\n');
          return {
            content: `I couldn't find a site matching "${siteQuery}". Here are the sites you can access:\n${siteList}`,
            mode: ResponseMode.NOT_FOUND,
            questionType,
            tokensUsed: 0,
          };
        }

        if (matches.length > 1) {
          const siteList = matches
            .map((s) => `- ${s.name} (${s.systemCode})`)
            .join('\n');
          return {
            content: `More than one site matches "${siteQuery}". Which one did you mean?\n${siteList}`,
            mode: ResponseMode.GENERAL,
            questionType,
            tokensUsed: 0,
          };
        }

        resolvedSiteId = matches[0].id;
        resolvedSiteName = matches[0].name;
      }

      if (!resolvedSiteId) {
        return {
          content:
            "I couldn't determine which site to use for this request. Please try again and include the site name.",
          mode: ResponseMode.NOT_FOUND,
          questionType,
          tokensUsed: 0,
        };
      }

      const order: { createdAt?: 'ASC' | 'DESC'; purchaseDate?: 'ASC' } = {};
      if (type === 'first') order.createdAt = 'ASC';
      else if (type === 'last' || type === 'latest' || type === 'newest')
        order.createdAt = 'DESC';
      else if (type === 'oldest') order.purchaseDate = 'ASC';

      const targetAsset = await this.assetRepository.findOne({
        where: { siteId: resolvedSiteId, isActive: true },
        order,
        select: ['id', 'name'],
      });

      if (!targetAsset) {
        const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
          primitive,
          questionType,
          {
            siteName: resolvedSiteName ?? contextName,
            appName: this.appName,
            isGlobal: false,
            assets: [],
            totalCount: 0,
            aggregateContext: `Ordinal query (${type}) for site "${resolvedSiteName ?? 'unknown'}": database returned no active assets.`,
            primitive,
            userPersona,
            knowledgeFallback: true,
            dataGapReason: 'ordinal_no_assets_in_site',
          },
        );
        const response = await this.callOpenAI(systemPrompt, question, history);
        return {
          content: response.content,
          mode: ResponseMode.GENERAL,
          questionType,
          tokensUsed: response.tokensUsed,
        };
      }

      return this.processAssetQuery(
        userId,
        resolvedSiteId,
        organizationId,
        resolvedSiteName ?? contextName,
        targetAsset.name,
        question,
        history,
        primitive,
        userPersona,
      );
    }

    // PEOPLE AGGREGATE
    if (questionType === QuestionType.PEOPLE_AGGREGATE) {
      return this.processPeopleAggregateQuery(
        userId,
        siteId,
        organizationId,
        contextName,
        question,
        history,
        primitive,
        userPersona,
      );
    }

    // ORGANIZATIONS & MEMBERS
    if (
      question.toLowerCase().includes('organization') ||
      question.toLowerCase().includes('org') ||
      question.toLowerCase().includes('member')
    ) {
      const orgs = await this.organizationRepository.find({
        where: { createdBy: userId },
        select: ['id', 'name', 'createdAt'],
      });

      const memberships = await this.siteMemberRepository.find({
        where: {
          userId,
          status: InvitationStatus.ACTIVE,
          site: { organizationId: organizationId ?? -1 },
        },
        select: ['siteId'],
      });
      const siteIds = memberships.map((m) => m.siteId);

      let totalMembers = 0;
      if (siteIds.length > 0) {
        totalMembers = await this.siteMemberRepository.count({
          where: { siteId: In(siteIds), status: InvitationStatus.ACTIVE },
        });
      }

      const { total: globalTotal } = await this.getAggregateAssetsGlobal(
        userId,
        organizationId,
      );

      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.UNKNOWN,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: true,
          aggregateContext: `User is asking about organizations or members. 
          Found ${orgs.length} organizations: ${orgs.map((o) => o.name).join(', ')}.
          Total active members across accessible sites: ${totalMembers}.
          Total Assets across organization: ${globalTotal}.`,
          primitive,
          userPersona,
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.UNKNOWN,
        tokensUsed: response.tokensUsed,
      };
    }

    // SPECIFIC PERSON
    if (questionType === QuestionType.SPECIFIC_PERSON) {
      return this.processPersonQuery(
        userId,
        siteId,
        organizationId,
        contextName,
        question,
        history,
        primitive,
        userPersona,
      );
    }

    // DEPARTMENT AGGREGATE
    if (
      questionType === QuestionType.DEPARTMENT_AGGREGATE ||
      question.toLowerCase().includes('department')
    ) {
      const depts = await this.departmentRepository.find({
        where: siteId ? { siteId } : { organizationId: organizationId ?? -1 },
        select: ['id', 'name'],
      });

      const { stats } = siteId
        ? await this.getAggregateAssets(siteId)
        : await this.getAggregateAssetsGlobal(userId, organizationId);

      if (depts.length > 0) {
        const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
          primitive,
          QuestionType.DEPARTMENT_AGGREGATE,
          {
            siteName: contextName,
            appName: this.appName,
            isGlobal: siteId === null,
            departments: depts.map((d) => ({ name: d.name, totalAssets: 0 })),
            primitive,
            userPersona,
            aggregateContext: `User is asking about departments. 
            Found ${depts.length} departments: ${depts.map((d) => d.name).join(', ')}.
            Current Stats: ${stats}.`,
          },
        );
        const response = await this.callOpenAI(systemPrompt, question, history);
        return {
          content: response.content,
          mode: ResponseMode.AGGREGATE,
          questionType: QuestionType.DEPARTMENT_AGGREGATE,
          tokensUsed: response.tokensUsed,
        };
      }

      return this.processDepartmentAggregateQuery(
        userId,
        siteId,
        organizationId,
        contextName,
        question,
        history,
        primitive,
        userPersona,
      );
    }

    // SPECIFIC DEPARTMENT
    if (questionType === QuestionType.SPECIFIC_DEPARTMENT) {
      return this.processDepartmentQuery(
        userId,
        siteId,
        organizationId,
        contextName,
        question,
        history,
        primitive,
        userPersona,
      );
    }

    if (
      questionType === QuestionType.AGGREGATE ||
      questionType === QuestionType.COMPARISON ||
      questionType === QuestionType.TREND
    ) {
      const { assets, total, stats } = siteId
        ? await this.getAggregateAssets(siteId)
        : await this.getAggregateAssetsGlobal(userId, organizationId);

      if (assets.length === 0) {
        const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
          primitive,
          questionType,
          {
            siteName: contextName,
            appName: this.appName,
            isGlobal: siteId === null,
            assets: [],
            totalCount: 0,
            aggregateContext: `Query: ${question}\n\n${stats}\n\nNo active assets in scope${siteId ? ` for ${contextName}` : ' across accessible sites'}.`,
            primitive,
            userPersona,
            knowledgeFallback: true,
            dataGapReason: 'zero_assets_in_scope',
          },
        );
        const response = await this.callOpenAI(systemPrompt, question, history);
        return {
          content: response.content,
          mode: ResponseMode.GENERAL,
          questionType,
          tokensUsed: response.tokensUsed,
        };
      }

      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        questionType,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          assets: assets.map((a) => this.toAssetPromptData(a)),
          totalCount: total,
          aggregateContext: `Query: ${question}\n\n${stats}`,
          primitive,
          userPersona,
        },
      );

      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.AGGREGATE,
        questionType,
        tokensUsed: response.tokensUsed,
      };
    }

    if (questionType === QuestionType.UNKNOWN) {
      const { assets, total, stats } = siteId
        ? await this.getAggregateAssets(siteId)
        : await this.getAggregateAssetsGlobal(userId, organizationId);

      const [deptCount, memberCount, siteCount] = await Promise.all([
        this.departmentRepository.count({
          where: siteId ? { siteId } : { organizationId: organizationId ?? -1 },
        }),
        this.siteMemberRepository.count({
          where: siteId
            ? { siteId, status: InvitationStatus.ACTIVE }
            : {
                userId,
                status: InvitationStatus.ACTIVE,
                site: { organizationId: organizationId ?? -1 },
              },
        }),
        siteId
          ? Promise.resolve(1)
          : this.siteRepository.count({
              where: { organizationId: organizationId ?? -1 },
            }),
      ]);

      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.UNKNOWN,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          assets: assets.map((a) => this.toAssetPromptData(a)),
          totalCount: total,
          aggregateContext: `Query: ${question}\n\n${stats}
          Current Snapshot:
          - Total Assets: ${total}
          - Departments: ${deptCount}
          - Active Members: ${memberCount}
          - Sites: ${siteCount}`,
          primitive,
          userPersona,
          knowledgeFallback: assets.length === 0,
          dataGapReason:
            assets.length === 0 ? 'unknown_query_empty_portfolio' : undefined,
        },
      );

      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.GENERAL,
        questionType,
        tokensUsed: response.tokensUsed,
      };
    }

    // Enhanced extraction first; legacy patterns catch names in varied phrasing.
    const assetName =
      EnhancedQuestionClassifier.extractAssetName(question) ??
      QuestionClassifier.extractAssetName(question);

    if (!assetName) {
      const lastAssetName = await this.getSessionContext(
        userId,
        organizationId ?? 0,
        siteId ?? 0,
      );
      if (lastAssetName) {
        return this.processAssetQuery(
          userId,
          siteId,
          organizationId,
          contextName,
          lastAssetName,
          question,
          history,
          primitive,
          userPersona,
        );
      }
      const { assets, total, stats } = siteId
        ? await this.getAggregateAssets(siteId)
        : await this.getAggregateAssetsGlobal(userId, organizationId);

      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.UNKNOWN,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          assets: assets.map((a) => this.toAssetPromptData(a)),
          totalCount: total,
          aggregateContext: `Query: ${question}\n\n${stats}\n\nNo specific asset name or tag ID was detected; interpret the question against the portfolio sample above or explain what identifier is needed.`,
          primitive,
          userPersona,
          knowledgeFallback: assets.length === 0,
          dataGapReason:
            assets.length === 0
              ? 'no_asset_named_and_empty_portfolio'
              : 'no_asset_named',
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.UNKNOWN,
        tokensUsed: response.tokensUsed,
      };
    }

    return this.processAssetQuery(
      userId,
      siteId,
      organizationId,
      contextName,
      assetName,
      question,
      history,
      primitive,
      userPersona,
    );
  }

  private async processAssetQuery(
    userId: number,
    siteId: number | null,
    organizationId: number | null,
    contextName: string,
    assetName: string,
    question: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    primitive?: QuestionPrimitive,
    userPersona?: string,
  ): Promise<{
    content: string;
    mode: ResponseMode;
    assetId?: number;
    assetName?: string;
    questionType?: string;
    tokensUsed?: number;
  }> {
    if (!primitive) {
      const questionIntent =
        EnhancedQuestionClassifier.classifyWithIntent(question);
      primitive = questionIntent.primitive;
      userPersona = questionIntent.userPersona;
    }

    let asset: Asset | null;

    try {
      if (siteId) {
        asset = await this.findAsset(siteId, assetName);
        if (!asset) asset = await this.findAssetFuzzy(siteId, assetName);
      } else {
        asset = await this.findAssetGlobal(userId, assetName, organizationId);
      }
    } catch (error) {
      if (error instanceof AmbiguousAssetError) {
        this.logger.warn(
          `Ambiguous asset lookup for user ${userId}, query "${assetName}": ${error.message}`,
        );
        return {
          content: error.message,
          mode: ResponseMode.GENERAL,
          questionType: QuestionType.SPECIFIC_ASSET,
        };
      }
      throw error;
    }

    if (!asset) {
      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.SPECIFIC_ASSET,
        {
          siteName: contextName,
          appName: this.appName,
          assetQuery: assetName,
          isGlobal: siteId === null,
          primitive,
          userPersona,
          knowledgeFallback: true,
          dataGapReason: 'asset_lookup_miss',
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, []);
      return {
        content: response.content,
        mode: ResponseMode.NOT_FOUND,
        assetName,
        questionType: QuestionType.SPECIFIC_ASSET,
        tokensUsed: response.tokensUsed,
      };
    }

    const tagId = asset.assetTagId ?? String(asset.id);
    const assetCacheKey = this.assetResponseKey(tagId, question);
    const assetCached = await this.cacheService.get<string>(assetCacheKey);

    if (assetCached) {
      this.logger.debug(
        `[CACHE HIT] Asset response for tag "${tagId}": "${question.slice(0, 60)}"`,
      );
      await this.saveSessionContext(
        userId,
        organizationId ?? 0,
        siteId ?? 0,
        asset.name,
      );
      return {
        content: assetCached,
        mode: ResponseMode.DATABASE,
        assetId: asset.id,
        assetName: asset.name,
        questionType: QuestionType.SPECIFIC_ASSET,
        tokensUsed: 0,
      };
    }

    const cachedInsight = await this.cacheService.get<string>(
      CHAT_CACHE_KEYS.LAST_INSIGHT(asset.id),
    );
    const lastInsight =
      typeof cachedInsight === 'string' ? cachedInsight : undefined;

    const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
      primitive,
      QuestionType.SPECIFIC_ASSET,
      {
        siteName: contextName,
        appName: this.appName,
        isGlobal: siteId === null,
        assetSiteName: this.extractSiteName(asset.site),
        asset: this.toAssetPromptData(asset),
        lastInsight,
        primitive,
        userPersona,
      },
    );

    const response = await this.callOpenAI(systemPrompt, question, history);

    await Promise.all([
      this.cacheService.set(
        assetCacheKey,
        response.content,
        RESPONSE_CACHE_TTL.ASSET_RESPONSE,
      ),
      this.cacheService.set(
        CHAT_CACHE_KEYS.LAST_INSIGHT(asset.id),
        response.content,
        CACHE_TTL.EXTRA_LONG,
      ),
    ]);

    await this.saveSessionContext(
      userId,
      organizationId ?? 0,
      siteId ?? 0,
      asset.name,
    );

    return {
      content: response.content,
      mode: ResponseMode.DATABASE,
      assetId: asset.id,
      assetName: asset.name,
      questionType: QuestionType.SPECIFIC_ASSET,
      tokensUsed: response.tokensUsed,
    };
  }

  private async processPersonQuery(
    userId: number,
    siteId: number | null,
    organizationId: number | null,
    contextName: string,
    question: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    primitive?: QuestionPrimitive,
    userPersona?: string,
  ): Promise<{
    content: string;
    mode: ResponseMode;
    questionType?: string;
    tokensUsed?: number;
  }> {
    if (!primitive) {
      const questionIntent =
        EnhancedQuestionClassifier.classifyWithIntent(question);
      primitive = questionIntent.primitive;
      userPersona = questionIntent.userPersona;
    }

    const personName = QuestionClassifier.extractPersonName(question);

    if (!personName) {
      return {
        content:
          "Could you tell me which person you're asking about? Please provide their name or email address.",
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.SPECIFIC_PERSON,
      };
    }

    const safePersonName = InputSanitizer.sanitizeAssetName(personName)
      .replace(/%/g, '\\%')
      .replace(/_/g, '\\_');

    let member: SiteMember | null = null;

    if (siteId) {
      member = await this.siteMemberRepository
        .createQueryBuilder('member')
        .leftJoinAndSelect('member.user', 'user')
        .leftJoinAndSelect('member.department', 'department')
        .where('member.siteId = :siteId', { siteId })
        .andWhere('member.status = :status', {
          status: InvitationStatus.ACTIVE,
        })
        .andWhere(
          '(LOWER(user.name) LIKE LOWER(:name) OR LOWER(user.email) LIKE LOWER(:email))',
          { name: `%${safePersonName}%`, email: `%${safePersonName}%` },
        )
        .getOne();
    } else {
      const memberships = await this.siteMemberRepository.find({
        where: {
          userId,
          status: InvitationStatus.ACTIVE,
          site: { organizationId: organizationId ?? -1 },
        },
        select: ['siteId'],
      });
      const siteIds = memberships.map((m) => m.siteId);
      if (siteIds.length > 0) {
        member = await this.siteMemberRepository
          .createQueryBuilder('member')
          .leftJoinAndSelect('member.user', 'user')
          .leftJoinAndSelect('member.department', 'department')
          .where('member.siteId IN (:...siteIds)', { siteIds })
          .andWhere('member.status = :status', {
            status: InvitationStatus.ACTIVE,
          })
          .andWhere(
            '(LOWER(user.name) LIKE LOWER(:name) OR LOWER(user.email) LIKE LOWER(:email))',
            { name: `%${safePersonName}%`, email: `%${safePersonName}%` },
          )
          .getOne();
      }
    }

    if (!member || !member.user) {
      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.SPECIFIC_PERSON,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          primitive,
          userPersona,
          knowledgeFallback: true,
          dataGapReason: 'person_lookup_miss',
          aggregateContext: `Searched for a person matching "${personName}" — no tenant record matched.`,
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, []);
      return {
        content: response.content,
        mode: ResponseMode.NOT_FOUND,
        questionType: QuestionType.SPECIFIC_PERSON,
        tokensUsed: response.tokensUsed,
      };
    }

    const memberUserId = member.userId;
    const [assignedCount, maintainedCount] = await Promise.all([
      memberUserId != null
        ? this.assetRepository.count({
            where: siteId
              ? { assignedToId: memberUserId, siteId, isActive: true }
              : { assignedToId: memberUserId, isActive: true },
          })
        : Promise.resolve(0),
      memberUserId != null
        ? this.assetRepository.count({
            where: siteId
              ? { maintainedById: memberUserId, siteId, isActive: true }
              : { maintainedById: memberUserId, isActive: true },
          })
        : Promise.resolve(0),
    ]);

    const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
      primitive,
      QuestionType.SPECIFIC_PERSON,
      {
        siteName: contextName,
        appName: this.appName,
        isGlobal: siteId === null,
        person: {
          name: member.user.name ?? 'Unknown',
          email: member.user.email,
          role: member.role,
          department: member.department?.name,
          assetAssignedCount: assignedCount,
          maintainedAssetCount: maintainedCount,
        },
        primitive,
        userPersona,
      },
    );

    const response = await this.callOpenAI(systemPrompt, question, history);
    return {
      content: response.content,
      mode: ResponseMode.DATABASE,
      questionType: QuestionType.SPECIFIC_PERSON,
      tokensUsed: response.tokensUsed,
    };
  }

  private async processPeopleAggregateQuery(
    userId: number,
    siteId: number | null,
    organizationId: number | null,
    contextName: string,
    question: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    primitive?: QuestionPrimitive,
    userPersona?: string,
  ): Promise<{
    content: string;
    mode: ResponseMode;
    questionType?: string;
    tokensUsed?: number;
  }> {
    if (!primitive) {
      const questionIntent =
        EnhancedQuestionClassifier.classifyWithIntent(question);
      primitive = questionIntent.primitive;
      userPersona = questionIntent.userPersona;
    }

    let members: SiteMember[] = [];

    if (siteId) {
      members = await this.siteMemberRepository.find({
        where: { siteId, status: InvitationStatus.ACTIVE },
        relations: ['user', 'department'],
        take: this.chatAssetLimit,
      });
    } else {
      const memberships = await this.siteMemberRepository.find({
        where: {
          userId,
          status: InvitationStatus.ACTIVE,
          site: { organizationId: organizationId ?? -1 },
        },
        select: ['siteId'],
      });
      const siteIds = memberships.map((m) => m.siteId);
      if (siteIds.length > 0) {
        members = await this.siteMemberRepository.find({
          where: { siteId: In(siteIds), status: InvitationStatus.ACTIVE },
          relations: ['user', 'department'],
          take: this.chatGlobalAssetLimit,
        });
      }
    }

    if (members.length === 0) {
      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.PEOPLE_AGGREGATE,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          people: [],
          primitive,
          userPersona,
          knowledgeFallback: true,
          dataGapReason: 'zero_staff_in_scope',
          aggregateContext: `Question: ${question}\nNo active site members returned for this scope.`,
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.PEOPLE_AGGREGATE,
        tokensUsed: response.tokensUsed,
      };
    }

    const memberUserIds = members
      .map((m) => m.userId)
      .filter((id): id is number => id != null);
    const [assignedRows, maintainedRows] = await Promise.all([
      memberUserIds.length > 0
        ? this.assetRepository
            .createQueryBuilder('a')
            .select('a.assignedToId', 'userId')
            .addSelect('COUNT(a.id)', 'cnt')
            .where(
              siteId
                ? 'a.assignedToId IN (:...ids) AND a.siteId = :siteId AND a.isActive = true'
                : 'a.assignedToId IN (:...ids) AND a.isActive = true',
              siteId ? { ids: memberUserIds, siteId } : { ids: memberUserIds },
            )
            .groupBy('a.assignedToId')
            .getRawMany<{ userId: number; cnt: string }>()
        : Promise.resolve([]),
      memberUserIds.length > 0
        ? this.assetRepository
            .createQueryBuilder('a')
            .select('a.maintainedById', 'userId')
            .addSelect('COUNT(a.id)', 'cnt')
            .where(
              siteId
                ? 'a.maintainedById IN (:...ids) AND a.siteId = :siteId AND a.isActive = true'
                : 'a.maintainedById IN (:...ids) AND a.isActive = true',
              siteId ? { ids: memberUserIds, siteId } : { ids: memberUserIds },
            )
            .groupBy('a.maintainedById')
            .getRawMany<{ userId: number; cnt: string }>()
        : Promise.resolve([]),
    ]);

    const assignedMap = new Map(
      assignedRows.map((r) => [Number(r.userId), parseInt(r.cnt, 10)]),
    );
    const maintainedMap = new Map(
      maintainedRows.map((r) => [Number(r.userId), parseInt(r.cnt, 10)]),
    );

    const peopleData = members.map((m) => ({
      name: m.user?.name ?? 'Unknown',
      email: m.user?.email,
      role: m.role,
      department: m.department?.name,
      assetAssignedCount:
        m.userId != null ? (assignedMap.get(m.userId) ?? 0) : 0,
      maintainedAssetCount:
        m.userId != null ? (maintainedMap.get(m.userId) ?? 0) : 0,
    }));

    const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
      primitive,
      QuestionType.PEOPLE_AGGREGATE,
      {
        siteName: contextName,
        appName: this.appName,
        isGlobal: siteId === null,
        people: peopleData,
        primitive,
        userPersona,
      },
    );

    const response = await this.callOpenAI(systemPrompt, question, history);
    return {
      content: response.content,
      mode: ResponseMode.AGGREGATE,
      questionType: QuestionType.PEOPLE_AGGREGATE,
      tokensUsed: response.tokensUsed,
    };
  }

  private async processDepartmentQuery(
    userId: number,
    siteId: number | null,
    organizationId: number | null,
    contextName: string,
    question: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    primitive?: QuestionPrimitive,
    userPersona?: string,
  ): Promise<{
    content: string;
    mode: ResponseMode;
    questionType?: string;
    tokensUsed?: number;
  }> {
    if (!primitive) {
      const questionIntent =
        EnhancedQuestionClassifier.classifyWithIntent(question);
      primitive = questionIntent.primitive;
      userPersona = questionIntent.userPersona;
    }

    const deptName = QuestionClassifier.extractDepartmentName(question);

    if (!deptName) {
      return {
        content:
          'Which department are you asking about? Please provide the department name.',
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.SPECIFIC_DEPARTMENT,
      };
    }

    let departmentData: {
      name: string;
      systemCode?: string;
      totalAssets?: number;
      totalValue?: number;
      openIssues?: number;
      healthStatus?: string;
      complianceStatus?: string;
    } | null = null;

    if (siteId) {
      const assets = await this.assetRepository
        .createQueryBuilder('asset')
        .leftJoinAndSelect('asset.department', 'department')
        .leftJoinAndSelect('asset.healthStatus', 'healthStatus')
        .leftJoinAndSelect('asset.complianceStatus', 'complianceStatus')
        .where('asset.siteId = :siteId', { siteId })
        .andWhere('asset.isActive = true')
        .andWhere('LOWER(department.name) LIKE LOWER(:deptName)', {
          deptName: `%${deptName}%`,
        })
        .getMany();

      if (assets.length > 0) {
        const deptRel = assets[0].department;
        const totalValue = assets.reduce(
          (sum, a) => sum + (parseFloat(String(a.currentValue ?? 0)) || 0),
          0,
        );

        const healthCounts = new Map<string, number>();
        assets.forEach((a) => {
          const hsRel = a.healthStatus;
          if (hsRel?.name)
            healthCounts.set(
              hsRel.name,
              (healthCounts.get(hsRel.name) ?? 0) + 1,
            );
        });
        const topHealth =
          healthCounts.size > 0
            ? [...healthCounts.entries()].sort((x, y) => y[1] - x[1])[0][0]
            : undefined;

        departmentData = {
          name: deptRel?.name ?? deptName,
          systemCode: deptRel?.systemCode,
          totalAssets: assets.length,
          totalValue,
          healthStatus: topHealth,
        };
      }
    }

    if (!departmentData) {
      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.SPECIFIC_DEPARTMENT,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          primitive,
          userPersona,
          knowledgeFallback: true,
          dataGapReason: 'department_lookup_miss',
          aggregateContext: `Searched for department "${deptName}" in asset assignments — no matching bucket in tenant data.`,
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, []);
      return {
        content: response.content,
        mode: ResponseMode.NOT_FOUND,
        questionType: QuestionType.SPECIFIC_DEPARTMENT,
        tokensUsed: response.tokensUsed,
      };
    }

    const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
      primitive,
      QuestionType.SPECIFIC_DEPARTMENT,
      {
        siteName: contextName,
        appName: this.appName,
        isGlobal: siteId === null,
        department: departmentData,
        primitive,
        userPersona,
      },
    );

    const response = await this.callOpenAI(systemPrompt, question, history);
    return {
      content: response.content,
      mode: ResponseMode.DATABASE,
      questionType: QuestionType.SPECIFIC_DEPARTMENT,
      tokensUsed: response.tokensUsed,
    };
  }

  private async processDepartmentAggregateQuery(
    userId: number,
    siteId: number | null,
    organizationId: number | null,
    contextName: string,
    question: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    primitive?: QuestionPrimitive,
    userPersona?: string,
  ): Promise<{
    content: string;
    mode: ResponseMode;
    questionType?: string;
    tokensUsed?: number;
  }> {
    if (!primitive) {
      const questionIntent =
        EnhancedQuestionClassifier.classifyWithIntent(question);
      primitive = questionIntent.primitive;
      userPersona = questionIntent.userPersona;
    }

    let assets: Asset[];

    if (siteId) {
      assets = await this.assetRepository.find({
        where: { siteId, isActive: true },
        relations: ['department', 'healthStatus', 'complianceStatus'],
        take: this.chatAssetLimit * 5,
      });
    } else {
      const { assets: globalAssets } = await this.getAggregateAssetsGlobal(
        userId,
        organizationId,
      );
      assets = globalAssets;
    }

    if (assets.length === 0) {
      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.DEPARTMENT_AGGREGATE,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          departments: [],
          primitive,
          userPersona,
          knowledgeFallback: true,
          dataGapReason: 'zero_assets_for_department_rollup',
          aggregateContext: `Question: ${question}\nNo active assets in scope — cannot build department rollup from DB.`,
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.DEPARTMENT_AGGREGATE,
        tokensUsed: response.tokensUsed,
      };
    }

    const deptMap = new Map<
      string,
      {
        name: string;
        systemCode?: string;
        totalAssets: number;
        totalValue: number;
        healthCounts: Map<string, number>;
      }
    >();

    assets.forEach((a) => {
      const deptRel = a.department;
      if (!deptRel) return;
      const key = deptRel.id?.toString() ?? deptRel.name;
      if (!deptMap.has(key)) {
        deptMap.set(key, {
          name: deptRel.name,
          systemCode: deptRel.systemCode,
          totalAssets: 0,
          totalValue: 0,
          healthCounts: new Map(),
        });
      }
      const entry = deptMap.get(key)!;
      entry.totalAssets += 1;
      entry.totalValue += parseFloat(String(a.currentValue ?? 0)) || 0;
      const hsRel = a.healthStatus;
      if (hsRel?.name)
        entry.healthCounts.set(
          hsRel.name,
          (entry.healthCounts.get(hsRel.name) ?? 0) + 1,
        );
    });

    const departments = Array.from(deptMap.values()).map((d) => {
      const topHealth =
        d.healthCounts.size > 0
          ? [...d.healthCounts.entries()].sort((a, b) => b[1] - a[1])[0][0]
          : undefined;
      return {
        name: d.name,
        systemCode: d.systemCode,
        totalAssets: d.totalAssets,
        totalValue: d.totalValue,
        healthStatus: topHealth,
      };
    });

    if (departments.length === 0) {
      const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
        primitive,
        QuestionType.DEPARTMENT_AGGREGATE,
        {
          siteName: contextName,
          appName: this.appName,
          isGlobal: siteId === null,
          departments: [],
          primitive,
          userPersona,
          knowledgeFallback: true,
          dataGapReason: 'no_department_links_on_assets',
          aggregateContext: `Question: ${question}\nAssets exist but none have department metadata to aggregate.`,
        },
      );
      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.DEPARTMENT_AGGREGATE,
        tokensUsed: response.tokensUsed,
      };
    }

    const systemPrompt = EnhancedPromptBuilder.buildEnhancedSystemPrompt(
      primitive,
      QuestionType.DEPARTMENT_AGGREGATE,
      {
        siteName: contextName,
        appName: this.appName,
        isGlobal: siteId === null,
        departments,
        primitive,
        userPersona,
      },
    );

    const response = await this.callOpenAI(systemPrompt, question, history);
    return {
      content: response.content,
      mode: ResponseMode.AGGREGATE,
      questionType: QuestionType.DEPARTMENT_AGGREGATE,
      tokensUsed: response.tokensUsed,
    };
  }

  private async callOpenAI(
    systemPrompt: string,
    userMessage: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  ): Promise<{ content: string; tokensUsed?: number }> {
    if (!this.openaiService.isEnabled()) {
      throw new Error(AI_NOT_CONFIGURED);
    }
    if (
      this.circuitBreakerOpenUntil > 0 &&
      Date.now() < this.circuitBreakerOpenUntil
    ) {
      throw new Error(
        'AI service temporarily unavailable due to repeated failures. Please try again in a moment.',
      );
    }

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(
        () => reject(new Error('OpenAI request timeout')),
        this.timeout,
      );
    });

    try {
      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: userMessage },
      ];

      const openai = this.openaiService.getClient();
      const result = await Promise.race([
        openai.chat.completions.create({
          model: this.openaiModel,
          max_tokens: this.maxTokens,
          temperature: this.openaiTemperature,
          messages,
        }),
        timeoutPromise,
      ]);

      clearTimeout(timeoutHandle);

      this.circuitBreakerFailures = 0;
      this.circuitBreakerOpenUntil = 0;

      const choice = result.choices[0];
      if (!choice) throw new Error('OpenAI returned no choices');
      if (choice.finish_reason === 'content_filter') {
        throw new Error(
          'Response was blocked by content filter. Please rephrase your question.',
        );
      }
      if (choice.finish_reason === 'length') {
        this.logger.warn(
          `OpenAI response truncated (finish_reason=length). Model: ${this.openaiModel}, maxTokens: ${this.maxTokens}. Consider increasing CHAT_MAX_TOKENS.`,
        );
      }

      const tokensUsed = result.usage?.total_tokens ?? 0;
      if (tokensUsed > 0) this.openaiService.trackTokenUsage(tokensUsed);

      return { content: choice.message?.content ?? '', tokensUsed };
    } catch (error) {
      clearTimeout(timeoutHandle);

      this.circuitBreakerFailures++;
      if (
        this.circuitBreakerFailures >= CHAT_DEFAULTS.CIRCUIT_BREAKER_THRESHOLD
      ) {
        this.circuitBreakerOpenUntil =
          Date.now() + CHAT_DEFAULTS.CIRCUIT_BREAKER_TIMEOUT;
        this.logger.error(
          `Circuit breaker opened after ${this.circuitBreakerFailures} failures`,
        );
      }

      if (!isOpenAIError(error)) {
        throw new Error('Failed to get AI response. Please try again.', {
          cause: error,
        });
      }
      if (error.status === 401 || error.status === 403) {
        this.logger.error(`OpenAI rejected the API key: ${error.message}`);
        throw new Error(AI_NOT_CONFIGURED, { cause: error });
      }
      if (
        error.status === 429 &&
        (error.code === 'insufficient_quota' || error.message.includes('quota'))
      ) {
        this.logger.error(`OpenAI quota exhausted: ${error.message}`);
        throw new Error(AI_QUOTA_EXCEEDED, { cause: error });
      }
      if (error.status === 429) {
        throw new Error('AI service is busy. Please try again shortly.', {
          cause: error,
        });
      }
      if (error.message.includes('content filter')) {
        throw new Error(error.message, { cause: error });
      }
      if (error.message.includes('timeout') || error.code === 'ECONNREFUSED') {
        throw new Error('AI service temporarily unavailable. Please retry.', {
          cause: error,
        });
      }

      this.logger.error(`OpenAI error: ${error.message}`);
      throw new Error('Failed to get AI response. Please try again.', {
        cause: error,
      });
    }
  }

  private toAssetPromptData(asset: Asset): AssetPromptData {
    const hs = asset.healthStatus;
    const assignedUser = asset.assignedTo;
    const maintainedUser = asset.maintainedBy;
    const catRel = asset.category;
    const deptRel = asset.department;
    const locRel = asset.location;
    const critRel = asset.criticality;

    return {
      name: asset.name,
      assetTagId: asset.assetTagId ?? undefined,
      siteName: asset.site?.name ?? undefined,
      healthStatus: hs?.name ?? undefined,
      healthStatusColor: hs?.color ?? undefined,
      assetState: asset.assetState?.name || undefined,
      complianceStatus: asset.complianceStatus?.name || undefined,
      category: catRel?.name ?? undefined,
      department: deptRel?.name ?? undefined,
      location: locRel?.name ?? undefined,
      criticality: critRel?.name ?? undefined,
      brand: asset.brand ?? undefined,
      model: asset.model ?? undefined,
      serialNumber: asset.serialNumber ?? undefined,
      description: asset.description ?? undefined,
      failureProbability: asset.failureProbability ?? undefined,
      purchaseCost: asset.purchaseCost ?? undefined,
      currentValue: asset.currentValue ?? undefined,
      purchaseDate: asset.purchaseDate ? String(asset.purchaseDate) : undefined,
      warrantyExpiry: asset.warrantyExpiry
        ? String(asset.warrantyExpiry)
        : undefined,
      maintenanceUpToDate: asset.maintenanceUpToDate ?? undefined,
      maintenanceScheduleFrequency:
        asset.maintenanceScheduleFrequency ?? undefined,
      lastMaintenanceDate: asset.lastMaintenanceDate
        ? String(asset.lastMaintenanceDate)
        : undefined,
      nextMaintenanceDate: asset.nextMaintenanceDate
        ? String(asset.nextMaintenanceDate)
        : undefined,
      assignedTo: assignedUser?.name ?? undefined,
      maintainedBy: maintainedUser?.name ?? undefined,
    };
  }

  private extractSiteName(site: Site | null | undefined): string | undefined {
    return site?.name ?? undefined;
  }

  private async getRecentHistory(
    sessionId: number,
  ): Promise<Array<{ role: 'user' | 'assistant'; content: string }>> {
    const recent = await this.messageRepository.find({
      where: { sessionId },
      order: { createdAt: 'DESC' },
      take: CHAT_DEFAULTS.CONVERSATION_HISTORY_PAIRS * 2,
      select: ['role', 'content'],
    });

    return recent
      .reverse()
      .filter(
        (
          m,
        ): m is ChatMessage & {
          role: MessageRole.USER | MessageRole.ASSISTANT;
        } => m.role === MessageRole.USER || m.role === MessageRole.ASSISTANT,
      )
      .map((m) => ({
        role:
          m.role === MessageRole.USER
            ? ('user' as const)
            : ('assistant' as const),
        content: m.content?.substring(0, 500) ?? '',
      }));
  }

  private async findAsset(
    siteId: number,
    nameOrTag: string,
  ): Promise<Asset | null> {
    const sanitized = InputSanitizer.sanitizeAssetName(nameOrTag);
    return this.assetRepository.findOne({
      where: [
        { siteId, name: sanitized, isActive: true },
        { siteId, assetTagId: sanitized, isActive: true },
      ],
      relations: [
        'healthStatus',
        'assetState',
        'complianceStatus',
        'site',
        'category',
        'department',
        'location',
        'criticality',
        'assignedTo',
        'maintainedBy',
      ],
    });
  }

  private async findAssetFuzzy(
    siteId: number,
    nameOrTag: string,
  ): Promise<Asset | null> {
    const sanitized = InputSanitizer.sanitizeAssetName(nameOrTag);
    const assets = await this.assetRepository.find({
      where: [
        { siteId, name: Like(`%${sanitized}%`), isActive: true },
        { siteId, assetTagId: Like(`%${sanitized}%`), isActive: true },
      ],
      relations: [
        'healthStatus',
        'assetState',
        'complianceStatus',
        'site',
        'category',
        'department',
        'location',
        'criticality',
        'assignedTo',
        'maintainedBy',
      ],
      take: 1,
    });
    return assets[0] ?? null;
  }

  private async findAssetGlobal(
    userId: number,
    nameOrTag: string,
    organizationId: number | null = null,
  ): Promise<Asset | null> {
    const sanitized = InputSanitizer.sanitizeAssetName(nameOrTag);
    const memberships = await this.siteMemberRepository.find({
      where: {
        userId,
        status: InvitationStatus.ACTIVE,
        site: { organizationId: organizationId ?? -1 },
      },
      select: ['siteId'],
    });
    const siteIds = memberships.map((m) => m.siteId);
    if (siteIds.length === 0) return null;

    const matches = await this.assetRepository
      .createQueryBuilder('asset')
      .leftJoinAndSelect('asset.site', 'site')
      .leftJoinAndSelect('asset.healthStatus', 'healthStatus')
      .leftJoinAndSelect('asset.assetState', 'assetState')
      .leftJoinAndSelect('asset.complianceStatus', 'complianceStatus')
      .leftJoinAndSelect('asset.category', 'category')
      .leftJoinAndSelect('asset.department', 'department')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.criticality', 'criticality')
      .leftJoinAndSelect('asset.assignedTo', 'assignedTo')
      .leftJoinAndSelect('asset.maintainedBy', 'maintainedBy')
      .where('asset.siteId IN (:...siteIds)', { siteIds })
      .andWhere('asset.isActive = true')
      .andWhere(
        '(asset.name = :name OR asset.assetTagId = :tag OR asset.name LIKE :fuzzy)',
        { name: sanitized, tag: sanitized, fuzzy: `%${sanitized}%` },
      )
      .getMany();

    if (matches.length === 0) return null;
    if (matches.length === 1) return matches[0];

    const siteNames = matches
      .map((a) => `"${a.site?.name ?? 'Unknown Site'}"`)
      .join(', ');
    throw new AmbiguousAssetError(
      `Multiple assets match "${nameOrTag}" across sites: ${siteNames}. ` +
        `Please specify the site, e.g. "${nameOrTag} at Production Facility".`,
    );
  }

  private async getAggregateStats(siteIds: number[]): Promise<string> {
    if (siteIds.length === 0) return '';

    const stats = (await this.assetRepository
      .createQueryBuilder('asset')
      .leftJoin('asset.healthStatus', 'health')
      .leftJoin('asset.complianceStatus', 'compliance')
      .select([
        'COUNT(asset.id) as total',
        "SUM(CASE WHEN compliance.name LIKE '%non-compliant%' OR compliance.name LIKE '%failed%' THEN 1 ELSE 0 END) as nonCompliant",
        'SUM(CASE WHEN asset.failureProbability >= 70 THEN 1 ELSE 0 END) as highFailure',
        "SUM(CASE WHEN health.name LIKE '%critical%' OR health.name LIKE '%bad%' THEN 1 ELSE 0 END) as criticalHealth",
        "SUM(CASE WHEN health.name LIKE '%warning%' OR health.name LIKE '%fair%' THEN 1 ELSE 0 END) as warningHealth",
      ])
      .where('asset.siteId IN (:...siteIds)', { siteIds })
      .andWhere('asset.isActive = true')
      .getRawOne()) as {
      total: string;
      nonCompliant: string;
      highFailure: string;
      criticalHealth: string;
      warningHealth: string;
    } | null;

    if (!stats) return '';

    return `DATABASE SUMMARY:
- Total Assets: ${stats.total || 0}
- Non-Compliant: ${stats.nonCompliant || 0}
- High Failure Risk: ${stats.highFailure || 0}
- Critical Health: ${stats.criticalHealth || 0}
- Warning Health: ${stats.warningHealth || 0}`;
  }

  private async getAggregateAssets(
    siteId: number,
  ): Promise<{ assets: Asset[]; total: number; stats: string }> {
    const [assets, total] = await this.assetRepository.findAndCount({
      where: { siteId, isActive: true },
      relations: [
        'healthStatus',
        'assetState',
        'complianceStatus',
        'category',
        'department',
      ],
      take: this.chatAssetLimit,
    });
    const stats = await this.getAggregateStats([siteId]);
    return { assets, total, stats };
  }

  private async getAggregateAssetsGlobal(
    userId: number,
    organizationId: number | null = null,
  ): Promise<{ assets: Asset[]; total: number; stats: string }> {
    const memberships = await this.siteMemberRepository.find({
      where: {
        userId,
        status: InvitationStatus.ACTIVE,
        site: { organizationId: organizationId ?? -1 }, // Force non-matching ID if null to prevent leakage
      },
      relations: ['site'],
      select: ['siteId'],
    });
    const siteIds = memberships.map((m) => m.siteId);
    if (siteIds.length === 0) return { assets: [], total: 0, stats: '' };

    const [assets, total] = await this.assetRepository.findAndCount({
      where: { siteId: In(siteIds), isActive: true },
      relations: [
        'site',
        'healthStatus',
        'assetState',
        'complianceStatus',
        'category',
        'department',
      ],
      take: this.chatGlobalAssetLimit,
    });
    const stats = await this.getAggregateStats(siteIds);
    return { assets, total, stats };
  }

  private async saveMessage(
    sessionId: number,
    role: MessageRole,
    content: string,
    mode?: ResponseMode,
  ): Promise<ChatMessage> {
    const message = this.messageRepository.create({
      sessionId,
      role,
      content,
      mode,
    });
    return this.messageRepository.save(message);
  }

  private async getSessionWithAccess(
    userId: number,
    sessionId: number,
    organizationId?: number,
    siteId?: number,
  ): Promise<ChatSession> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, isActive: true },
    });
    if (!session) throw new NotFoundException('Chat session not found');
    if (session.userId !== userId)
      throw new ForbiddenException('Access denied');

    // Enforce organization and site isolation
    const reqOrgId = organizationId || null;
    const sessionOrgId = session.organizationId || null;

    if (reqOrgId !== null && reqOrgId !== sessionOrgId) {
      this.logger.warn(
        `Isolation breach attempt: user ${userId} requested session ${sessionId} (org ${sessionOrgId}) but is in org ${reqOrgId}`,
      );
      throw new ForbiddenException(
        'This chat session belongs to a different organization.',
      );
    }

    const reqSiteId = siteId || null;
    const sessionSiteId = session.siteId || null;

    if (reqSiteId !== null && reqSiteId !== sessionSiteId) {
      this.logger.warn(
        `Isolation breach attempt: user ${userId} requested session ${sessionId} (site ${sessionSiteId}) but is in site ${reqSiteId}`,
      );
      throw new ForbiddenException(
        'This chat session belongs to a different site.',
      );
    }

    return session;
  }

  private async checkUserAccess(userId: number, siteId: number): Promise<void> {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });
    if (!site) throw new NotFoundException('Site not found');

    if (!site.organization) {
      this.logger.warn(
        `Site ${siteId} has no organization — treating as access denied.`,
      );
      throw new ForbiddenException('Access denied');
    }

    if (site.organization.createdBy === userId) return;

    const member = await this.siteMemberRepository.findOne({
      where: { siteId, userId, status: InvitationStatus.ACTIVE },
    });
    if (!member)
      throw new ForbiddenException('User is not a member of this site');
  }

  private async checkRateLimit(userId: number): Promise<void> {
    const key = RATE_LIMIT_KEYS.CHAT_USER(userId);
    const HOUR_IN_SECONDS = 3600;

    try {
      const current = await this.cacheService.get<number>(key);

      if (current != null && current >= this.rateLimitPerHour) {
        throw new BadRequestException(
          'Rate limit exceeded. Please try again later.',
        );
      }

      const next = (current ?? 0) + 1;

      if (current == null) {
        await this.cacheService.set(key, next, HOUR_IN_SECONDS);
      } else {
        const remainingTtl = await this.cacheService.ttl(key);

        const ttlToUse =
          typeof remainingTtl === 'number' && remainingTtl > 0
            ? remainingTtl
            : HOUR_IN_SECONDS;
        await this.cacheService.set(key, next, ttlToUse);
      }
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error(
        `Rate limit cache error for user ${userId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      throw new BadRequestException(
        'Unable to verify rate limit. Please try again.',
      );
    }
  }

  private async saveSessionContext(
    userId: number,
    organizationId: number,
    siteId: number,
    assetName: string,
  ): Promise<void> {
    try {
      await this.cacheService.set(
        CHAT_CACHE_KEYS.USER_CONTEXT(userId, organizationId, siteId),
        assetName,
        this.sessionContextTtl,
      );
    } catch (error) {
      this.logger.error(
        `Failed to save session context: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    }
  }

  private async getSessionContext(
    userId: number,
    organizationId: number,
    siteId: number,
  ): Promise<string | null> {
    try {
      return await this.cacheService.get<string>(
        CHAT_CACHE_KEYS.USER_CONTEXT(userId, organizationId, siteId),
      );
    } catch (error) {
      this.logger.error(
        `Failed to get session context: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return null;
    }
  }

  private async invalidateSessionListCache(userId: number): Promise<void> {
    try {
      await this.cacheService.delPattern(`chat:sessions:user:${userId}:*`);
    } catch (error) {
      this.logger.error(
        `Failed to invalidate session list cache: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    }
  }

  private async invalidateSessionCaches(
    userId: number,
    siteId: number | null,
    sessionId: number,
  ): Promise<void> {
    try {
      await Promise.all([
        this.cacheService.del(CHAT_CACHE_KEYS.SESSION(sessionId)),
        this.cacheService.delPattern(`chat:sessions:user:${userId}:*`),
        this.cacheService.delPattern(`chat:messages:session:${sessionId}:*`),
      ]);
    } catch (error) {
      this.logger.error(
        `Failed to invalidate session caches: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    }
  }

  private async autoGenerateTitle(
    sessionId: number,
    firstMessage: string,
  ): Promise<void> {
    if (!firstMessage) return;
    const title = firstMessage.substring(0, 255);
    await this.sessionRepository.update(sessionId, {
      title: title.length < firstMessage.length ? `${title}...` : title,
    });
  }

  private getErrorMessage(error: unknown): string {
    const message = error instanceof Error ? error.message : '';
    if (message === AI_NOT_CONFIGURED || message === AI_QUOTA_EXCEEDED)
      return 'The AI assistant is not available right now. Your message was saved, and the rest of Assetilo works as usual. Please try again later or contact your administrator.';
    if (message.includes('Rate limit') || message.includes('busy'))
      return 'Too many requests. Please wait a moment before trying again.';
    if (message.includes('timeout'))
      return 'The request took too long. Please try a simpler question.';
    if (message.includes('unavailable'))
      return 'AI service is temporarily unavailable. Please try again in a few moments.';
    return 'I encountered an error processing your request. Please try again.';
  }
}
