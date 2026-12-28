export type AskAiFeedbackQuestion = {
  id: string;
  category: string;
  feedbackQuestion: string;
};

type Listener = (questions: AskAiFeedbackQuestion[]) => void;

const listeners = new Set<Listener>();

export function emitAskAiFeedbackDue(questions: AskAiFeedbackQuestion[]) {
  if (questions.length === 0) return;
  for (const listener of listeners) listener(questions);
}

export function subscribeAskAiFeedbackDue(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
