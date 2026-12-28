import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { resolveActorProfileId } from '../../user-management/common/actor.js';
import {
  AskAiFeedbackService,
  type AskAiFeedbackQuestionDto,
} from '../feedback/feedback.service.js';

export type AskAiHistoryThreadDto = {
  id: string;
  title: string | null;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  lastProvider: string | null;
  lastModelName: string | null;
};

export type AskAiHistoryMessageDto = {
  id: string;
  requestJson: unknown;
  responseJson: unknown;
  messageStatus: 'processing' | 'completed' | 'failed' | 'cancelled';
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  provider: string | null;
  modelName: string | null;
  createdAt: string;
  shouldPrompt?: boolean;
  questions?: AskAiFeedbackQuestionDto[];
};

@Injectable()
export class AskAiHistoryService {
  constructor(
    private readonly db: PrismaService,
    private readonly feedback: AskAiFeedbackService,
  ) {}

  async listThreads(
    session: UserSession,
    opts?: { archived?: boolean },
  ): Promise<AskAiHistoryThreadDto[]> {
    const { userId } = await this.actor(session);
    const rows = await this.db.chatThreads.findMany({
      where: {
        userId,
        isDeleted: false,
        isActive: true,
        isArchived: opts?.archived === true,
      },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      take: 40,
    });
    if (!rows.length) return [];
    const lasts = await this.db.chatMessages.findMany({
      where: { chatId: { in: rows.map((r) => r.id) }, isDeleted: false, isActive: true },
      orderBy: { createdAt: 'desc' },
      distinct: ['chatId'],
      select: { chatId: true, createdAt: true, provider: true, modelName: true },
    });
    const lastByChat = new Map(lasts.map((m) => [m.chatId, m]));
    return rows
      .map((r) => {
        const last = lastByChat.get(r.id);
        return {
          id: r.id,
          title: r.chatTitle,
          isPinned: r.isPinned,
          isArchived: r.isArchived,
          createdAt: r.createdAt.toISOString(),
          updatedAt: (last?.createdAt ?? r.createdAt).toISOString(),
          lastProvider: last?.provider ?? null,
          lastModelName: last?.modelName ?? null,
        };
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }

  async getThread(session: UserSession, id: string) {
    const { userId } = await this.actor(session);
    const thread = await this.ownedThread(id, userId);
    const messages = await this.db.chatMessages.findMany({
      where: { chatId: id, isDeleted: false, isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    const last = messages.at(-1);
    return {
      id: thread.id,
      title: thread.chatTitle,
      isPinned: thread.isPinned,
      isArchived: thread.isArchived,
      createdAt: thread.createdAt.toISOString(),
      updatedAt: (last?.createdAt ?? thread.createdAt).toISOString(),
      lastProvider: last?.provider ?? null,
      lastModelName: last?.modelName ?? null,
      messages: messages.map((m) => ({
        id: m.id,
        requestJson: m.requestJson,
        responseJson: m.responseJson,
        messageStatus: m.messageStatus,
        inputTokens: m.inputTokens,
        outputTokens: m.outputTokens,
        totalTokens: m.totalTokens,
        provider: m.provider,
        modelName: m.modelName,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }

  async createThread(session: UserSession, title?: string): Promise<AskAiHistoryThreadDto> {
    const { userId, userEmail } = await this.actor(session);
    const row = await this.db.chatThreads.create({
      data: { userId, userEmail, chatTitle: title?.trim().slice(0, 250) || null },
    });
    return {
      id: row.id,
      title: row.chatTitle,
      isPinned: row.isPinned,
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.createdAt.toISOString(),
      lastProvider: null,
      lastModelName: null,
    };
  }

  async patchThread(
    session: UserSession,
    id: string,
    body: { title?: string; isPinned?: boolean; isArchived?: boolean },
  ): Promise<AskAiHistoryThreadDto> {
    const { userId } = await this.actor(session);
    await this.ownedThread(id, userId);
    const row = await this.db.chatThreads.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { chatTitle: body.title.trim().slice(0, 250) || null } : {}),
        ...(body.isPinned !== undefined ? { isPinned: body.isPinned } : {}),
        ...(body.isArchived !== undefined ? { isArchived: body.isArchived } : {}),
      },
    });
    return {
      id: row.id,
      title: row.chatTitle,
      isPinned: row.isPinned,
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.createdAt.toISOString(),
      lastProvider: null,
      lastModelName: null,
    };
  }

  async softDeleteThread(session: UserSession, id: string): Promise<void> {
    const { userId } = await this.actor(session);
    await this.ownedThread(id, userId);
    await this.markThreadsDeleted([id], new Date());
  }

  async clearHistory(session: UserSession): Promise<{ threads: number }> {
    const { userId } = await this.actor(session);
    const threads = await this.db.chatThreads.findMany({
      where: { userId, isDeleted: false },
      select: { id: true },
    });
    if (!threads.length) return { threads: 0 };
    await this.markThreadsDeleted(threads.map((t) => t.id), new Date());
    return { threads: threads.length };
  }

  /**
   * Flag-only UPDATE. Prisma `@updatedAt` would rewrite chatMessages.updatedAt.
   */
  private async markThreadsDeleted(ids: string[], now: Date): Promise<void> {
    const idList = Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));
    await this.db.$transaction([
      this.db.$executeRaw`
        UPDATE ai."chatThreads"
        SET "isDeleted" = true, "deletedAt" = ${now}, "isActive" = false
        WHERE id IN (${idList})
      `,
      this.db.$executeRaw`
        UPDATE ai."chatMessages"
        SET "isDeleted" = true, "deletedAt" = ${now}, "isActive" = false
        WHERE "chatId" IN (${idList}) AND "isDeleted" = false
      `,
    ]);
  }

  async appendMessage(
    session: UserSession,
    chatId: string,
    body: {
      requestJson: Record<string, unknown>;
      responseJson?: Record<string, unknown> | null;
      inputTokens?: number | null;
      outputTokens?: number | null;
      totalTokens?: number | null;
      provider?: string | null;
      modelName?: string | null;
      responseTimeMs?: number | null;
      messageStatus?: 'processing' | 'completed' | 'failed' | 'cancelled';
    },
  ): Promise<AskAiHistoryMessageDto> {
    const { userId } = await this.actor(session);
    const thread = await this.ownedThread(chatId, userId);
    const reqText =
      typeof body.requestJson?.text === 'string'
        ? body.requestJson.text.trim()
        : typeof body.requestJson?.message === 'string'
          ? String(body.requestJson.message).trim()
          : '';
    if (!thread.chatTitle && reqText) {
      await this.db.chatThreads.update({
        where: { id: chatId },
        data: { chatTitle: reqText.slice(0, 250) },
      });
    }
    const messageStatus = body.messageStatus ?? 'completed';
    const row = await this.db.chatMessages.create({
      data: {
        chatId,
        requestJson: body.requestJson as object,
        responseJson: (body.responseJson ?? undefined) as object | undefined,
        inputTokens: body.inputTokens ?? null,
        completionTokens: null,
        outputTokens: body.outputTokens ?? null,
        totalTokens: body.totalTokens ?? null,
        provider: body.provider ?? null,
        modelName: body.modelName ?? null,
        responseTimeMs: body.responseTimeMs ?? null,
        messageStatus,
      },
    });
    const prompt =
      messageStatus === 'completed'
        ? await this.feedback.promptAfterCompletedTurn(userId)
        : { shouldPrompt: false, questions: [] as AskAiFeedbackQuestionDto[] };
    return {
      id: row.id,
      requestJson: row.requestJson,
      responseJson: row.responseJson,
      messageStatus: row.messageStatus,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      totalTokens: row.totalTokens,
      provider: row.provider,
      modelName: row.modelName,
      createdAt: row.createdAt.toISOString(),
      shouldPrompt: prompt.shouldPrompt,
      questions: prompt.questions,
    };
  }

  private async actor(session: UserSession) {
    const userId = await resolveActorProfileId(this.db, session);
    const userEmail = session.user.email?.trim();
    if (!userEmail) throw new ForbiddenException('Session email is required');
    return { userId, userEmail };
  }

  private async ownedThread(id: string, userId: string) {
    const row = await this.db.chatThreads.findFirst({ where: { id, userId, isDeleted: false } });
    if (!row) throw new NotFoundException('Chat not found');
    return row;
  }
}
