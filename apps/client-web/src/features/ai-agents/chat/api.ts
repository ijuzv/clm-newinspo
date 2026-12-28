import type { AiAgentContextItem } from '../context/context.js';
import { readAskAiVisual, type AskAiVisual } from '../visual/picture.js';

const API_BASE = import.meta.env?.VITE_API_URL ?? 'http://localhost:3000/api';

/** Mirror server cap in ask-ai-policy.ts — server is authoritative. */
export const ASK_AI_MAX_MESSAGE_CHARS = 4000;
export const ASK_AI_MESSAGE_TOO_LONG = `Your message is too long. Please keep questions under ${ASK_AI_MAX_MESSAGE_CHARS} characters.`;
export const ASK_AI_CHAT_ERROR =
  'Ask AI is temporarily unavailable. Please try again.';

export type AiChatHistoryItem = {
  role: 'user' | 'assistant';
  content: string;
};

export type AiChatBody = {
  message: string;
  conversationId?: string;
  history?: AiChatHistoryItem[];
  context?: AiAgentContextItem[];
  locale?: string;
  /** IANA timezone from the device (e.g. America/New_York). */
  timeZone?: string;
};

export type AiChatUsage = {
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  provider?: string | null;
  modelName?: string | null;
};

export type AiStreamCallbacks = {
  onStatus?: (text: string) => void;
  onReplace?: () => void;
  onChunk: (token: string) => void;
  onVisual?: (visual: AskAiVisual) => void;
  onUsage?: (usage: AiChatUsage) => void;
};

/**
 * Stream Ask AI response from `/api/ai/chat` (SSE).
 * Shows status during tool calls; streams only the final answer.
 */
export async function streamAiChat(
  body: AiChatBody,
  callbacks: AiStreamCallbacks,
  signal?: AbortSignal,
): Promise<string> {
  const res = await fetch(`${API_BASE}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(ASK_AI_CHAT_ERROR);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });

    const frames = buf.split('\n\n');
    buf = frames.pop() ?? '';

    for (const frame of frames) {
      const eventLine = frame.match(/^event:\s*(.+)$/m)?.[1]?.trim();
      const dataLine = frame.match(/^data:\s*(.+)$/m)?.[1]?.trim();
      if (!dataLine) continue;

      let payload: unknown;
      try {
        payload = JSON.parse(dataLine);
      } catch {
        continue;
      }

      if (eventLine === 'error') {
        // Never surface raw/technical payloads in the chat bubble.
        throw new Error(ASK_AI_CHAT_ERROR);
      }
      // Same Ask AI trace lines as the server console (debug only — not chat UI).
      if (eventLine === 'trace' && payload && typeof payload === 'object') {
        const { stage, ...rest } = payload as { stage?: string } & Record<
          string,
          unknown
        >;
        console.log(`[Ask AI ${stage ?? 'trace'}]`, rest);
      }
      if (eventLine === 'status' && typeof payload === 'string') {
        callbacks.onStatus?.(payload);
      }
      if (eventLine === 'replace') {
        full = '';
        callbacks.onReplace?.();
      }
      if (eventLine === 'chunk' && typeof payload === 'string') {
        full += payload;
        callbacks.onChunk(payload);
      }
      if (eventLine === 'visual') {
        const visual = readAskAiVisual(payload);
        if (visual) callbacks.onVisual?.(visual);
      }
      if (eventLine === 'done' && payload && typeof payload === 'object') {
        callbacks.onUsage?.(payload as AiChatUsage);
      }
    }
  }

  return full || 'No response from Ask AI.';
}
