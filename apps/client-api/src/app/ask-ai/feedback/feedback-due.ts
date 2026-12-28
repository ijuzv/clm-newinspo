/** Include a question when it is on and the user has reached its own limit. */

export type FeedbackQuestionCadence = {
  id: string;
  category: string;
  feedbackQuestion: string;
  isEnabled: boolean | null;
  askFeedbackPromptLimit: number | null;
};

export function isQuestionDue(opts: {
  isEnabled: boolean | null;
  limit: number | null;
  liveCount: number;
  lastAt: number;
}): boolean {
  if (!opts.isEnabled) return false;
  const frequency = opts.limit ?? 0;
  if (frequency < 1) return false;
  return opts.liveCount >= opts.lastAt + frequency;
}

export function dueFeedbackQuestions<T extends FeedbackQuestionCadence>(
  questions: T[],
  liveCount: number,
  lastAt: number,
): T[] {
  return questions.filter((q) =>
    isQuestionDue({
      isEnabled: q.isEnabled,
      limit: q.askFeedbackPromptLimit,
      liveCount,
      lastAt,
    }),
  );
}
