import type { AiAgentContextItem } from '../context/context.js';
import type { AiChatUsage } from '../chat/api.js';
import type { AskAiFeedbackQuestion } from '../feedback/bus.js';
import { readAskAiVisual, type AskAiVisual } from '../visual/picture.js';

const API_BASE = import.meta.env?.VITE_API_URL ?? 'http://localhost:3000/api';

export type AiHistoryThread = {
  id: string;
  title: string | null;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  lastProvider: string | null;
  lastModelName: string | null;
};

export type AiHistoryMessage = {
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
  questions?: AskAiFeedbackQuestion[];
};

async function historyFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
          const res = await fetch(`${API_BASE}/ai/history${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(
      res.status >= 500
        ? 'Something went wrong loading chat history. Please try again.'
        : 'Could not load chat history.',
    );
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export function listAiHistoryThreads(archived = false): Promise<AiHistoryThread[]> {
  const q = archived ? '?archived=1' : '';
  return historyFetch<AiHistoryThread[]>(`/threads${q}`);
}

export function createAiHistoryThread(title?: string): Promise<AiHistoryThread> {
  return historyFetch<AiHistoryThread>('/threads', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function getAiHistoryThread(id: string): Promise<
  AiHistoryThread & { messages: AiHistoryMessage[] }
> {
  return historyFetch(`/threads/${id}`);
}

export function patchAiHistoryThread(
  id: string,
  body: { title?: string; isPinned?: boolean; isArchived?: boolean },
): Promise<AiHistoryThread> {
  return historyFetch(`/threads/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

/** Soft-delete one thread (+ messages in DB). */
export function softDeleteAiHistoryThread(id: string): Promise<void> {
  return historyFetch(`/threads/${id}`, { method: 'DELETE' });
}

/** Soft-delete all threads + messages for the user. */
export function clearAiHistory(): Promise<{ threads: number }> {
  return historyFetch('/clear', { method: 'POST', body: '{}' });
}

export function appendAiHistoryMessage(
  chatId: string,
  body: {
    requestJson: Record<string, unknown>;
    responseJson?: Record<string, unknown> | null;
    inputTokens?: number | null;
    outputTokens?: number | null;
    totalTokens?: number | null;
    provider?: string | null;
    modelName?: string | null;
    messageStatus?: 'processing' | 'completed' | 'failed' | 'cancelled';
  },
): Promise<AiHistoryMessage> {
  return historyFetch(`/threads/${chatId}/messages`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export type UiHistoryTurn = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  usage?: AiChatUsage;
  visual?: AskAiVisual;
};

/** Map stored JSON turns into panel/page message shape. */
export function turnsFromHistoryMessages(
  messages: AiHistoryMessage[],
): { turns: UiHistoryTurn[]; contextItems: AiAgentContextItem[] } {
  const turns: UiHistoryTurn[] = [];
  let contextItems: AiAgentContextItem[] = [];
  for (const m of messages) {
    const req = (m.requestJson ?? {}) as Record<string, unknown>;
    const res = (m.responseJson ?? {}) as Record<string, unknown>;
    const userText =
      (typeof req.text === 'string' && req.text) ||
      (typeof req.message === 'string' && req.message) ||
      '';
    if (Array.isArray(req.contextItems)) {
      contextItems = req.contextItems as AiAgentContextItem[];
    } else if (Array.isArray(req.context)) {
      contextItems = req.context as AiAgentContextItem[];
    }
    if (userText) {
      turns.push({
        id: `${m.id}-u`,
        role: 'user',
        text: userText,
      });
    }
    const assistantText = typeof res.text === 'string' ? res.text : '';
    const visual = readAskAiVisual(res.visual);
    if (assistantText) {
      turns.push({
        id: `${m.id}-a`,
        role: 'assistant',
        text: assistantText,
        ...(visual ? { visual } : {}),
        usage:
          m.inputTokens != null ||
          m.outputTokens != null ||
          m.totalTokens != null
            ? {
                inputTokens: m.inputTokens,
                outputTokens: m.outputTokens,
                totalTokens: m.totalTokens,
              }
            : undefined,
      });
    }
  }
  return { turns, contextItems };
}
