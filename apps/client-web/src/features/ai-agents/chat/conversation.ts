import { create } from 'zustand';
import type { AiAgentContextItem } from '../context/context.js';
import {
  ASK_AI_CHAT_ERROR,
  ASK_AI_MAX_MESSAGE_CHARS,
  ASK_AI_MESSAGE_TOO_LONG,
  streamAiChat,
  type AiChatUsage,
} from './api.js';
import {
  appendAiHistoryMessage,
  createAiHistoryThread,
  getAiHistoryThread,
  turnsFromHistoryMessages,
} from '../history/api.js';
import { emitAskAiFeedbackDue } from '../feedback/bus.js';
import type { AskAiVisual } from '../visual/picture.js';

export type AskAiTurn = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  status?: string;
  streaming?: boolean;
  usage?: AiChatUsage;
  visual?: AskAiVisual;
};

type AskAiConversation = {
  turns: AskAiTurn[];
  contextItems: AiAgentContextItem[];
  threadId: string | null;
  isPending: boolean;
};

const EMPTY: AskAiConversation = {
  turns: [],
  contextItems: [],
  threadId: null,
  isPending: false,
};

/**
 * The one live Ask AI conversation, shared by the side panel and the full
 * page, so switching views never interrupts a streaming answer.
 */
export const useAskAiConversation = create<AskAiConversation>(() => EMPTY);

const { setState: set, getState: get } = useAskAiConversation;
let inFlight: AbortController | null = null;

function patchTurn(id: string, patch: Partial<AskAiTurn>) {
  set((s) => ({
    turns: s.turns.map((m) => (m.id === id ? { ...m, ...patch } : m)),
  }));
}

export function setAskAiContextItems(
  update: (prev: AiAgentContextItem[]) => AiAgentContextItem[],
) {
  set((s) => ({ contextItems: update(s.contextItems) }));
}

/** Stops any in-flight answer and clears the live thread. */
export function resetAskAiConversation() {
  inFlight?.abort();
  inFlight = null;
  set(EMPTY);
}

export async function openAskAiThread(id: string) {
  if (get().threadId === id) return;
  const detail = await getAiHistoryThread(id);
  if (get().threadId === detail.id) return;
  const { turns, contextItems } = turnsFromHistoryMessages(detail.messages);
  inFlight?.abort();
  inFlight = null;
  set({ threadId: detail.id, turns, contextItems, isPending: false });
}

async function saveTurn(
  chatId: string,
  input: {
    userText: string;
    contextItems: AiAgentContextItem[];
    assistantText: string;
    usage?: AiChatUsage;
    visual?: AskAiVisual;
    messageStatus: 'completed' | 'failed' | 'cancelled';
  },
) {
  const chips = input.contextItems.map(({ kind, id, label }) => ({
    kind,
    id,
    label,
  }));
  const saved = await appendAiHistoryMessage(chatId, {
    requestJson: {
      text: input.userText,
      message: input.userText,
      context: chips,
      contextItems: chips,
    },
    responseJson: {
      text: input.assistantText,
      ...(input.visual ? { visual: input.visual } : {}),
    },
    inputTokens: input.usage?.inputTokens ?? null,
    outputTokens: input.usage?.outputTokens ?? null,
    totalTokens: input.usage?.totalTokens ?? null,
    provider: input.usage?.provider ?? null,
    modelName: input.usage?.modelName ?? null,
    messageStatus: input.messageStatus,
  });
  if (saved.shouldPrompt) emitAskAiFeedbackDue(saved.questions ?? []);
}

export async function sendAskAi(
  text: string,
  opts: { locale: string; cancelledText: string },
) {
  const trimmed = text.trim();
  const { turns, contextItems, isPending, threadId } = get();
  if (!trimmed || isPending) return;
  const userTurn: AskAiTurn = {
    id: `u-${Date.now()}`,
    role: 'user',
    text: trimmed,
  };
  if (trimmed.length > ASK_AI_MAX_MESSAGE_CHARS) {
    set({
      turns: [
        ...turns,
        userTurn,
        { id: `a-${Date.now()}`, role: 'assistant', text: ASK_AI_MESSAGE_TOO_LONG },
      ],
    });
    return;
  }

  const agentId = `a-${Date.now()}`;
  const controller = new AbortController();
  inFlight = controller;
  const isCurrent = () => inFlight === controller;
  set({
    isPending: true,
    turns: [
      ...turns,
      userTurn,
      { id: agentId, role: 'assistant', text: '', streaming: true },
    ],
  });

  let assistantText = '';
  let usage: AiChatUsage | undefined;
  let visual: AskAiVisual | undefined;
  let chatId = threadId ?? undefined;
  const ensureThread = async () => {
    if (chatId) return chatId;
    chatId = (await createAiHistoryThread(trimmed)).id;
    if (isCurrent()) set({ threadId: chatId });
    return chatId;
  };
  const turn = () => ({
    userText: trimmed,
    contextItems,
    assistantText,
    usage,
    visual,
  });

  try {
    await streamAiChat(
      {
        message: trimmed,
        conversationId: chatId,
        context: contextItems,
        history: turns
          .map((m) => ({
            role: m.role,
            content: m.text?.trim() ?? '',
          }))
          .filter((m) => m.content),
        locale: opts.locale,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      {
        onStatus: (status) => patchTurn(agentId, { status }),
        onReplace: () => {
          assistantText = '';
          patchTurn(agentId, { text: '', status: undefined });
        },
        onChunk: (token) => {
          assistantText += token;
          patchTurn(agentId, { text: assistantText, status: undefined });
        },
        onVisual: (next) => {
          visual = next;
          patchTurn(agentId, { visual: next });
        },
        onUsage: (u) => {
          usage = u;
          patchTurn(agentId, { usage: u });
        },
      },
      controller.signal,
    );

    try {
      await saveTurn(await ensureThread(), { ...turn(), messageStatus: 'completed' });
    } catch (historyErr) {
      console.error('Ask AI history could not be saved.', historyErr);
    }
  } catch (err) {
    const cancelled = (err as { name?: string }).name === 'AbortError';
    assistantText = cancelled
      ? opts.cancelledText
      : err instanceof Error
        ? err.message
        : ASK_AI_CHAT_ERROR;
    if (chatId || !cancelled) {
      try {
        await saveTurn(await ensureThread(), {
          ...turn(),
          messageStatus: cancelled ? 'cancelled' : 'failed',
        });
      } catch (error) {
        console.error('Ask AI failure could not be saved.', error);
      }
    }
    if (!cancelled) patchTurn(agentId, { text: assistantText });
  } finally {
    patchTurn(agentId, { streaming: false, status: undefined });
    if (isCurrent()) {
      inFlight = null;
      set({ isPending: false });
    }
  }
}
