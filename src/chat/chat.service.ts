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
import { CacheService } from '../cache/cache.service';
import {
  CHAT_CACHE_KEYS,
  RATE_LIMIT_KEYS,
} from '../shared/constants/cache-keys.constant';
import { InputSanitizer } from './utils/input-sanitizer.util';
import {
  QuestionClassifier,
  QuestionType,
} from './utils/question-classifier.util';
import { PromptBuilder } from './utils/prompt-builder.util';
import {
  CreateChatSessionDto,
  SendMessageDto,
  UpdateSessionDto,
  GetSessionsDto,
  GetMessagesDto,
} from './dto/chat.dto';
import { User } from '../auth/entities/user.entity';
import { AssetState } from '../global-attributes/entities/asset-state.entity';
import { ComplianceStatus } from '../global-attributes/entities/compliance-status.entity';
import { HealthStatus } from '../global-attributes/entities/health-status.entity';
import {
  MessageListResult,
  SessionListResult,
} from '../insight/types/chat-response.types';

// FIX (TS4053): Types live in a dedicated shared file so that both ChatService
// and ChatController can import them by name. When the types were declared
// inline in chat.service.ts, the compiler could not resolve them from the
// controller's perspective ("return type from external module cannot be named").

const CONVERSATION_HISTORY_PAIRS = 5;

/** Slim DTO consumed by prompt templates — no entity relations exposed */
interface AssetPromptData {
  name: string;
  siteName?: string;
  healthScore?: number;
  assetState?: { name: string };
  complianceStatus?: { name: string };
}

interface MessageCountRow {
  sessionId: number;
  count: string;
}

/**
 * Narrowing guard for OpenAI SDK errors.
 * FIX (preserve-caught-error): Using an interface + type guard instead of
 * a cast (`error as { status?: number }`) means:
 *   1. `cause` receives the real `Error` instance (not a cast object), so
 *      the rule `preserve-caught-error` is satisfied.
 *   2. `.status` and `.code` are accessed through a proper intersection,
 *      not via unsafe property access on `unknown`.
 */
interface OpenAIErrorShape extends Error {
  status?: number;
  code?: string;
}
function isOpenAIError(err: unknown): err is OpenAIErrorShape {
  return err instanceof Error;
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly openai: OpenAI;
  private readonly maxTokens: number;
  private readonly timeout: number;
  private readonly rateLimitPerHour: number;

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
    private cacheService: CacheService,
    private configService: ConfigService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) throw new Error('OPENAI_API_KEY is required');

    this.openai = new OpenAI({ apiKey });
    this.maxTokens = parseInt(
      this.configService.get<string>('CHAT_MAX_TOKENS', '800'),
      10,
    );
    this.timeout = this.configService.get<number>('CHAT_TIMEOUT_MS', 30000);
    this.rateLimitPerHour = this.configService.get<number>(
      'CHAT_RATE_LIMIT_PER_HOUR',
      100,
    );

    this.logger.log('ChatService initialized');
  }

  // ═══════════════════════════════════════════════════════════════
  // SESSION MANAGEMENT
  // ═══════════════════════════════════════════════════════════════

  async createSession(
    userId: number,
    createDto: CreateChatSessionDto,
  ): Promise<ChatSession> {
    if (createDto.siteId) {
      await this.checkUserAccess(userId, createDto.siteId);
    }

    let title = createDto.title;
    if (!title) {
      if (createDto.siteId) {
        const site = await this.siteRepository.findOne({
          where: { id: createDto.siteId },
          select: ['name'],
        });
        title = `Chat - ${site?.name ?? 'Site'}`;
      } else {
        title = 'Global Chat';
      }
    }

    const session = this.sessionRepository.create({
      userId,
      siteId: createDto.siteId ?? null,
      title,
    });

    const saved = await this.sessionRepository.save(session);
    await this.cacheService.delPattern(`chat:sessions:user:${userId}:*`);
    this.logger.log(
      `Session ${saved.id} created for user ${userId} (${createDto.siteId ? 'site' : 'global'})`,
    );
    return saved;
  }

  async getUserSessions(
    userId: number,
    dto: GetSessionsDto,
  ): Promise<SessionListResult> {
    if (dto.siteId) {
      await this.checkUserAccess(userId, dto.siteId);
    }

    const page = dto.page ?? 1;
    const limit = Math.min(dto.limit ?? 10, 100);
    const cacheKey = CHAT_CACHE_KEYS.SESSION_LIST(
      userId,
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

    // Single GROUP BY instead of N per-session count queries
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

    await this.cacheService.set(cacheKey, result, 300);
    return result;
  }

  async updateSession(
    userId: number,
    sessionId: number,
    updateDto: UpdateSessionDto,
  ): Promise<ChatSession> {
    const session = await this.getSessionWithAccess(userId, sessionId);
    if (updateDto.title) session.title = updateDto.title.substring(0, 255);
    const updated = await this.sessionRepository.save(session);
    await this.invalidateSessionCaches(userId, session.siteId, sessionId);
    return updated;
  }

  async deleteSession(userId: number, sessionId: number): Promise<void> {
    const session = await this.getSessionWithAccess(userId, sessionId);
    session.isActive = false;
    await this.sessionRepository.save(session);
    await this.invalidateSessionCaches(userId, session.siteId, sessionId);
  }

  // ═══════════════════════════════════════════════════════════════
  // MESSAGE HANDLING
  // ═══════════════════════════════════════════════════════════════

  async sendMessage(
    userId: number,
    sessionId: number,
    sendDto: SendMessageDto,
  ): Promise<ChatMessage> {
    const session = await this.getSessionWithAccess(userId, sessionId);
    await this.checkRateLimit(userId);

    const sanitizedContent = InputSanitizer.sanitize(sendDto.content);
    if (!sanitizedContent)
      throw new BadRequestException('Invalid message content');

    if (InputSanitizer.isSuspicious(sanitizedContent)) {
      this.logger.warn(
        `Suspicious input from user ${userId}: ${sanitizedContent.substring(0, 100)}`,
      );
    }

    await this.saveMessage(sessionId, MessageRole.USER, sanitizedContent);

    try {
      const history = await this.getRecentHistory(sessionId);
      const response = await this.processQuestion(
        userId,
        session.siteId,
        sanitizedContent,
        history,
      );

      const assistantMessage = await this.saveMessage(
        sessionId,
        MessageRole.ASSISTANT,
        response.content,
        response.mode,
      );

      session.lastMessage = response.content.substring(0, 500);
      session.updatedAt = new Date();
      await this.sessionRepository.save(session);

      if (
        session.title === 'New Chat' ||
        session.title === 'Global Chat' ||
        session.title.startsWith('Chat -')
      ) {
        this.autoGenerateTitle(session.id, sanitizedContent).catch(() => {
          // Non-critical — swallow
        });
      }

      await this.invalidateSessionCaches(userId, session.siteId, sessionId);
      return assistantMessage;
    } catch (error) {
      const errorMessage = await this.saveMessage(
        sessionId,
        MessageRole.ASSISTANT,
        this.getErrorMessage(error),
      );
      this.logger.error(
        `Error processing message for session ${sessionId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return errorMessage;
    }
  }

  async getMessages(
    userId: number,
    sessionId: number,
    dto: GetMessagesDto,
  ): Promise<MessageListResult> {
    await this.getSessionWithAccess(userId, sessionId);

    const page = dto.page ?? 1;
    const limit = Math.min(dto.limit ?? 50, 100);
    const cacheKey = CHAT_CACHE_KEYS.MESSAGE_LIST(sessionId, page, limit);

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

    await this.cacheService.set(cacheKey, result, 300);
    return result;
  }

  // ═══════════════════════════════════════════════════════════════
  // CORE AI LOGIC
  // ═══════════════════════════════════════════════════════════════

  private async processQuestion(
    userId: number,
    siteId: number | null,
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
    const questionType = QuestionClassifier.classify(question);

    let contextName: string;
    if (siteId) {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        select: ['name'],
      });
      contextName = site?.name ?? 'this site';
    } else {
      const user = await this.userRepository.findOne({
        where: { id: userId },
        relations: ['organizations'],
      });
      contextName = user?.organizations?.[0]?.name ?? 'your organization';
    }

    if (questionType === QuestionType.WRITE_INTENT) {
      return {
        content:
          'I cannot modify asset data directly. Please use the asset management interface.',
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.WRITE_INTENT,
      };
    }

    if (questionType === QuestionType.DEFINITION) {
      const systemPrompt = PromptBuilder.buildSystemPrompt(questionType, {
        siteName: contextName,
        isGlobal: siteId === null,
      });
      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.DEFINITION,
        questionType,
        tokensUsed: response.tokensUsed,
      };
    }

    if (
      questionType === QuestionType.AGGREGATE ||
      questionType === QuestionType.COMPARISON
    ) {
      const assets = siteId
        ? await this.getAggregateAssets(siteId)
        : await this.getAggregateAssetsGlobal(userId);

      if (assets.length === 0) {
        return {
          content: `No assets found${siteId ? ` in ${contextName}` : ' across your sites'}.`,
          mode: ResponseMode.NOT_FOUND,
          questionType,
        };
      }

      const systemPrompt = PromptBuilder.buildSystemPrompt(questionType, {
        siteName: contextName,
        isGlobal: siteId === null,
        assets: assets.map((a) => this.toAssetPromptData(a)),
        aggregateContext: `Query: ${question}`,
      });

      const response = await this.callOpenAI(systemPrompt, question, history);
      return {
        content: response.content,
        mode: ResponseMode.AGGREGATE,
        questionType,
        tokensUsed: response.tokensUsed,
      };
    }

    const assetName = QuestionClassifier.extractAssetName(question);

    if (!assetName) {
      const lastAssetName = siteId
        ? await this.getSessionContext(userId, siteId)
        : null;

      if (lastAssetName) {
        return this.processAssetQuery(
          userId,
          siteId,
          contextName,
          lastAssetName,
          question,
          history,
        );
      }

      return {
        content:
          'Which asset are you referring to? Please provide the asset name or tag ID.',
        mode: ResponseMode.GENERAL,
        questionType: QuestionType.UNKNOWN,
      };
    }

    return this.processAssetQuery(
      userId,
      siteId,
      contextName,
      assetName,
      question,
      history,
    );
  }

  private async processAssetQuery(
    userId: number,
    siteId: number | null,
    contextName: string,
    assetName: string,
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
    let asset: Asset | null;

    if (siteId) {
      asset = await this.findAsset(siteId, assetName);
      if (!asset) asset = await this.findAssetFuzzy(siteId, assetName);
    } else {
      asset = await this.findAssetGlobal(userId, assetName);
    }

    if (!asset) {
      const systemPrompt = PromptBuilder.buildSystemPrompt(
        QuestionType.SPECIFIC_ASSET,
        {
          siteName: contextName,
          assetQuery: assetName,
          isGlobal: siteId === null,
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

    const cachedInsight = await this.cacheService.get<string>(
      CHAT_CACHE_KEYS.LAST_INSIGHT(asset.id),
    );
    const lastInsight =
      typeof cachedInsight === 'string' ? cachedInsight : undefined;

    const systemPrompt = PromptBuilder.buildSystemPrompt(
      QuestionType.SPECIFIC_ASSET,
      {
        siteName: contextName,
        isGlobal: siteId === null,
        assetSiteName: this.extractSiteName(asset.site),
        asset: this.toAssetPromptData(asset),
        lastInsight,
      },
    );

    const response = await this.callOpenAI(systemPrompt, question, history);

    await this.cacheService.set(
      CHAT_CACHE_KEYS.LAST_INSIGHT(asset.id),
      response.content,
      86400,
    );

    if (siteId) {
      await this.saveSessionContext(userId, siteId, asset.name);
    }

    return {
      content: response.content,
      mode: ResponseMode.DATABASE,
      assetId: asset.id,
      assetName: asset.name,
      questionType: QuestionType.SPECIFIC_ASSET,
      tokensUsed: response.tokensUsed,
    };
  }

  /**
   * FIX (preserve-caught-error): The caught value is first checked with
   * `isOpenAIError()` (which asserts `err instanceof Error`). Every re-throw
   * passes that same `Error` instance as `cause`, not a copy or cast object.
   * This satisfies the rule because `cause` now holds the *original* error
   * with its real stack trace intact.
   */
  private async callOpenAI(
    systemPrompt: string,
    userMessage: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  ): Promise<{ content: string; tokensUsed?: number }> {
    const timeoutError = new Error('OpenAI request timeout');
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(timeoutError), this.timeout),
    );

    try {
      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: userMessage },
      ];

      const result = await Promise.race([
        this.openai.chat.completions.create({
          model: 'gpt-4o-mini',
          max_tokens: this.maxTokens,
          temperature: 0.5,
          messages,
        }),
        timeoutPromise,
      ]);

      return {
        content: result.choices[0]?.message?.content ?? '',
        tokensUsed: result.usage?.total_tokens,
      };
    } catch (error) {
      // Guard: narrows `unknown` to `Error` so we can pass it as `cause`
      // without any cast. Satisfies `preserve-caught-error`.
      if (!isOpenAIError(error)) {
        // Non-Error thrown (very rare). Wrap it and attach the original value as cause.
        throw new Error('Failed to get AI response. Please try again.', {
          cause: error,
        });
      }

      if (error.status === 429) {
        throw new Error('AI service is busy. Please try again shortly.', {
          cause: error, // `error` is typed as `OpenAIErrorShape extends Error`
        });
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

  // ═══════════════════════════════════════════════════════════════
  // TYPE-SAFE RELATION EXTRACTORS
  // ═══════════════════════════════════════════════════════════════

  private extractStateName(
    state: AssetState | null | undefined,
  ): string | undefined {
    return state?.name ?? undefined;
  }

  private extractComplianceName(
    status: ComplianceStatus | null | undefined,
  ): string | undefined {
    return status?.name ?? undefined;
  }

  private extractScore(
    healthStatus: HealthStatus | null | undefined,
  ): number | undefined {
    if (!healthStatus) return undefined;
    const hs = healthStatus as HealthStatus & { score?: number };
    return typeof hs.score === 'number' ? hs.score : undefined;
  }

  private extractSiteName(site: Site | null | undefined): string | undefined {
    return site?.name ?? undefined;
  }

  private toAssetPromptData(asset: Asset): AssetPromptData {
    const stateName = this.extractStateName(asset.assetState);
    const complianceName = this.extractComplianceName(asset.complianceStatus);

    return {
      name: asset.name,
      siteName: this.extractSiteName(asset.site),
      healthScore: this.extractScore(asset.healthStatus),
      assetState: stateName ? { name: stateName } : undefined,
      complianceStatus: complianceName ? { name: complianceName } : undefined,
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════════════════════

  private async getRecentHistory(
    sessionId: number,
  ): Promise<Array<{ role: 'user' | 'assistant'; content: string }>> {
    const recent = await this.messageRepository.find({
      where: { sessionId },
      order: { createdAt: 'DESC' },
      take: CONVERSATION_HISTORY_PAIRS * 2,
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
        content: m.content.substring(0, 500),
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
      relations: ['healthStatus', 'assetState', 'complianceStatus', 'site'],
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
      relations: ['healthStatus', 'assetState', 'complianceStatus', 'site'],
      take: 1,
    });
    return assets[0] ?? null;
  }

  private async findAssetGlobal(
    userId: number,
    nameOrTag: string,
  ): Promise<Asset | null> {
    const sanitized = InputSanitizer.sanitizeAssetName(nameOrTag);
    const memberships = await this.siteMemberRepository.find({
      where: { userId, status: InvitationStatus.ACTIVE },
      select: ['siteId'],
    });
    const siteIds = memberships.map((m) => m.siteId);
    if (siteIds.length === 0) return null;

    return this.assetRepository
      .createQueryBuilder('asset')
      .leftJoinAndSelect('asset.site', 'site')
      .leftJoinAndSelect('asset.healthStatus', 'healthStatus')
      .leftJoinAndSelect('asset.assetState', 'assetState')
      .leftJoinAndSelect('asset.complianceStatus', 'complianceStatus')
      .where('asset.siteId IN (:...siteIds)', { siteIds })
      .andWhere('asset.isActive = true')
      .andWhere(
        '(asset.name = :name OR asset.assetTagId = :tag OR asset.name LIKE :fuzzy)',
        { name: sanitized, tag: sanitized, fuzzy: `%${sanitized}%` },
      )
      .getOne();
  }

  private async getAggregateAssets(siteId: number): Promise<Asset[]> {
    return this.assetRepository.find({
      where: { siteId, isActive: true },
      relations: ['healthStatus', 'assetState', 'complianceStatus'],
      take: 20,
    });
  }

  private async getAggregateAssetsGlobal(userId: number): Promise<Asset[]> {
    const memberships = await this.siteMemberRepository.find({
      where: { userId, status: InvitationStatus.ACTIVE },
      select: ['siteId'],
    });
    const siteIds = memberships.map((m) => m.siteId);
    if (siteIds.length === 0) return [];

    return this.assetRepository.find({
      where: { siteId: In(siteIds), isActive: true },
      relations: ['site', 'healthStatus', 'assetState', 'complianceStatus'],
      take: 50,
    });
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
  ): Promise<ChatSession> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, isActive: true },
    });
    if (!session) throw new NotFoundException('Chat session not found');
    if (session.userId !== userId)
      throw new ForbiddenException('Access denied');
    return session;
  }

  private async checkUserAccess(userId: number, siteId: number): Promise<void> {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });
    if (!site) throw new NotFoundException('Site not found');
    if (site.organization.createdBy === userId) return;

    const member = await this.siteMemberRepository.findOne({
      where: { siteId, userId, status: InvitationStatus.ACTIVE },
    });
    if (!member)
      throw new ForbiddenException('User is not a member of this site');
  }

  private async checkRateLimit(userId: number): Promise<void> {
    const key = RATE_LIMIT_KEYS.CHAT_USER(userId);
    const current = await this.cacheService.get<number>(key);
    if (current != null && current >= this.rateLimitPerHour) {
      throw new BadRequestException(
        'Rate limit exceeded. Please try again later.',
      );
    }
    await this.cacheService.set(key, (current ?? 0) + 1, 3600);
  }

  private async saveSessionContext(
    userId: number,
    siteId: number,
    assetName: string,
  ): Promise<void> {
    await this.cacheService.set(
      CHAT_CACHE_KEYS.USER_CONTEXT(userId, siteId),
      assetName,
      1800,
    );
  }

  private async getSessionContext(
    userId: number,
    siteId: number,
  ): Promise<string | null> {
    return this.cacheService.get<string>(
      CHAT_CACHE_KEYS.USER_CONTEXT(userId, siteId),
    );
  }

  private async invalidateSessionCaches(
    userId: number,
    siteId: number | null,
    sessionId: number,
  ): Promise<void> {
    await Promise.all([
      this.cacheService.del(CHAT_CACHE_KEYS.SESSION(sessionId)),
      this.cacheService.delPattern(`chat:sessions:user:${userId}:*`),
      this.cacheService.delPattern(`chat:messages:session:${sessionId}:*`),
    ]);
  }

  private async autoGenerateTitle(
    sessionId: number,
    firstMessage: string,
  ): Promise<void> {
    const title = firstMessage.substring(0, 50);
    await this.sessionRepository.update(sessionId, {
      title: title.length < firstMessage.length ? `${title}...` : title,
    });
  }

  private getErrorMessage(error: unknown): string {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('Rate limit') || message.includes('busy'))
      return 'Too many requests. Please wait a moment before trying again.';
    if (message.includes('timeout'))
      return 'The request took too long. Please try a simpler question.';
    if (message.includes('unavailable'))
      return 'AI service is temporarily unavailable. Please try again in a few moments.';
    return 'I encountered an error processing your request. Please try again.';
  }
}
