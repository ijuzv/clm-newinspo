import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { resolveActorProfileId } from '../../user-management/common/actor.js';
import { dueFeedbackQuestions } from './feedback-due.js';

export type AskAiFeedbackQuestionDto = {
  id: string;
  category: string;
  feedbackQuestion: string;
};

export type AskAiFeedbackPromptDto = {
  shouldPrompt: boolean;
  questions: AskAiFeedbackQuestionDto[];
};

const questionSelect = {
  id: true,
  category: true,
  feedbackQuestion: true,
  isEnabled: true,
  askFeedbackPromptLimit: true,
} as const;

@Injectable()
export class AskAiFeedbackService {
  constructor(private readonly db: PrismaService) {}

  async listQuestions(): Promise<AskAiFeedbackQuestionDto[]> {
    return this.db.feedbackQuestions.findMany({
      where: { isEnabled: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true, category: true, feedbackQuestion: true },
    });
  }

  async promptAfterCompletedTurn(userId: string): Promise<AskAiFeedbackPromptDto> {
    const state = await this.dueState(userId);
    if (!state.shouldPrompt) return { shouldPrompt: false, questions: [] };
    return { shouldPrompt: true, questions: state.questions };
  }

  async submit(
    session: UserSession,
    body: {
      ratings: { questionId: string; rating: number }[];
      feedbackComment?: string | null;
    },
  ): Promise<{ id: string }> {
    const userId = await resolveActorProfileId(this.db, session);
    const state = await this.dueState(userId);
    if (!state.shouldPrompt) throw new BadRequestException('Ask AI feedback is not due');
    const byId = new Map(body.ratings.map((r) => [r.questionId, r.rating]));
    if (
      state.questions.length === 0 ||
      state.questions.some((q) => !validRating(byId.get(q.id)))
    ) {
      throw new BadRequestException('All feedback questions need a 1–5 rating');
    }
    const row = await this.db.$transaction(async (tx) => {
      const header = await tx.userFeedback.create({
        data: {
          userId,
          feedbackComment: body.feedbackComment?.trim() || null,
          questionaryCount: state.liveCount,
          promptLimit: state.frequency,
          status: 'submitted',
        },
      });
      await tx.userFeedbackDetails.createMany({
        data: state.questions.map((q) => ({
          feedbackId: header.id,
          questionId: q.id,
          rating: byId.get(q.id) ?? null,
        })),
      });
      return header;
    });
    return { id: row.id };
  }

  async remind(session: UserSession): Promise<{ id: string }> {
    const userId = await resolveActorProfileId(this.db, session);
    const state = await this.dueState(userId);
    if (!state.shouldPrompt) throw new BadRequestException('Ask AI feedback is not due');
    const row = await this.db.userFeedback.create({
      data: {
        userId,
        feedbackComment: null,
        questionaryCount: state.liveCount,
        promptLimit: state.frequency,
        status: 'skipped',
      },
    });
    return { id: row.id };
  }

  private async dueState(userId: string) {
    const catalog = await this.db.feedbackQuestions.findMany({
      orderBy: { createdAt: 'asc' },
      select: questionSelect,
    });
    const empty = {
      shouldPrompt: false,
      liveCount: 0,
      lastAt: 0,
      frequency: 1,
      questions: [] as AskAiFeedbackQuestionDto[],
    };
    if (!catalog.some((q) => q.isEnabled && (q.askFeedbackPromptLimit ?? 0) >= 1)) return empty;
    const [liveCount, agg] = await Promise.all([
      this.db.chatMessages.count({
        where: { isDeleted: false, messageStatus: 'completed', chatThreads: { userId } },
      }),
      this.db.userFeedback.aggregate({
        where: { userId },
        _max: { questionaryCount: true },
      }),
    ]);
    const lastAt = agg._max.questionaryCount ?? 0;
    const due = dueFeedbackQuestions(catalog, liveCount, lastAt);
    const questions = due.map(({ id, category, feedbackQuestion }) => ({
      id,
      category,
      feedbackQuestion,
    }));
    const frequency = Math.min(...due.map((q) => q.askFeedbackPromptLimit ?? 1));
    return {
      shouldPrompt: questions.length > 0,
      liveCount,
      lastAt,
      frequency: Number.isFinite(frequency) ? frequency : 1,
      questions,
    };
  }
}

function validRating(n: number | undefined): n is number {
  return n === 1 || n === 2 || n === 3 || n === 4 || n === 5;
}
