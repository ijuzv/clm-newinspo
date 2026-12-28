import { useRef, useState, useId, useEffect, useMemo, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowsPointingOutIcon,
  ClockIcon,
  PaperAirplaneIcon,
  PlusIcon,
  SparklesIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../form-builder/lib/utils.js';
import { withContextItem } from './context/context.js';
import {
  filterAiAgentQuestions,
  AI_AGENTS_DEFAULT_PLACEMENT,
  AI_AGENTS_DEFAULT_WIDTH,
  AI_AGENTS_PLACEMENT_KEY,
  AI_AGENTS_WIDTH_KEY,
  clampAiAgentsWidth,
  parseAiAgentsPlacement,
  type AiAgentsPlacement,
} from './suggestions.js';
import { usePermissions } from '../../lib/permissions/index.js';
import { AiAgentsContextPicker } from './context/context-picker.js';
import { ASK_AI_MAX_MESSAGE_CHARS } from './chat/api.js';
import { AgentMessageText, StreamingDots } from './chat/message-text.js';
import { AskAiVisualView } from './visual/visual.js';
import {
  openAskAiThread,
  resetAskAiConversation,
  sendAskAi,
  setAskAiContextItems,
  useAskAiConversation,
} from './chat/conversation.js';
import { AiAgentsHistoryList } from './history/history-list.js';
import { listAiHistoryThreads } from './history/api.js';
import { useAiChatHistory } from './history/use-history.js';

type AiAgentsPanelProps = {
  open: boolean;
  onClose: () => void;
  /** Expand to full-page Ask AI route. */
  onExpandFullPage?: () => void;
};

function readStoredWidth(): number {
  if (typeof window === 'undefined') return AI_AGENTS_DEFAULT_WIDTH;
  const raw = localStorage.getItem(AI_AGENTS_WIDTH_KEY);
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) ? clampAiAgentsWidth(n) : AI_AGENTS_DEFAULT_WIDTH;
}

function readStoredPlacement(): AiAgentsPlacement {
  if (typeof window === 'undefined') return AI_AGENTS_DEFAULT_PLACEMENT;
  return parseAiAgentsPlacement(
    localStorage.getItem(AI_AGENTS_PLACEMENT_KEY),
  );
}

export function AiAgentsPanel({
  open,
  onClose,
  onExpandFullPage,
}: AiAgentsPanelProps) {
  const { t, i18n } = useTranslation('aiAgents');
  const { canAny } = usePermissions();
  const suggestedQuestions = useMemo(
    () => filterAiAgentQuestions({ canAny }),
    [canAny],
  );
  const titleId = useId();
  const {
    turns: messages,
    contextItems,
    threadId,
    isPending,
  } = useAskAiConversation();
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);
  const [placement] = useState<AiAgentsPlacement>(readStoredPlacement);
  const [width, setWidth] = useState(readStoredWidth);
  const [draft, setDraft] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const {
    threads: historyThreads,
    setThreads: setHistoryThreads,
    historyLoading,
    refreshThreads,
  } = useAiChatHistory({ autoLoad: false });
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const listEndRef = useRef<HTMLDivElement>(null);
  const isFloat = placement === 'float';
  const contextIds = new Set(contextItems.map((item) => item.id));

  useEffect(() => {
    if (!open) return;
    void refreshThreads();
  }, [open, refreshThreads]);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    setVisible(false);
    const id = window.setTimeout(() => setMounted(false), 200);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isPending]);

  // Opening the panel, or a chat picked from recents, lands on the latest message.
  useEffect(() => {
    if (!open || !visible || showHistory || !messages.length) return;
    const id = window.requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, visible, showHistory, threadId, messages.length]);

  useEffect(() => {
    function onMove(e: PointerEvent) {
      const drag = dragRef.current;
      if (!drag) return;
      const delta = drag.startX - e.clientX;
      setWidth(clampAiAgentsWidth(drag.startWidth + delta));
    }
    function onUp() {
      if (!dragRef.current) return;
      dragRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      localStorage.setItem(AI_AGENTS_WIDTH_KEY, String(width));
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [width]);

  useEffect(() => {
    if (!showHistory) return;
    void listAiHistoryThreads(showArchived).then(setHistoryThreads).catch(() => {
      setHistoryThreads([]);
    });
  }, [showHistory, showArchived, setHistoryThreads]);

  function handleNewChat() {
    resetAskAiConversation();
    setDraft('');
    setShowHistory(false);
  }

  function startResize(e: ReactPointerEvent) {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startWidth: width };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }

  function ask(text: string) {
    if (!text.trim() || isPending) return;
    setShowHistory(false);
    setDraft('');
    void sendAskAi(text, {
      locale: i18n.resolvedLanguage ?? i18n.language,
      cancelledText: t('chatCancelled'),
    });
  }

  if (!mounted) return null;

  return (
    <div
      className={cn(
        'clm-ai-agents-root',
        isFloat ? 'clm-ai-agents-root--float' : 'clm-ai-agents-root--dock',
      )}
      role="presentation"
    >
      {isFloat ? (
        <button
          type="button"
          className={cn(
            'clm-ai-agents-backdrop',
            visible ? 'clm-ai-agents-backdrop--open' : null,
          )}
          aria-label={t('close')}
          onClick={onClose}
        />
      ) : null}
      <aside
        role="dialog"
        aria-modal={isFloat}
        aria-labelledby={titleId}
        className={cn(
          'clm-ai-agents-panel',
          isFloat ? 'clm-ai-agents-panel--float' : 'clm-ai-agents-panel--dock',
          visible ? 'clm-ai-agents-panel--open' : null,
        )}
        style={{ width: !isFloat && !visible ? 0 : width }}
      >
        <button
          type="button"
          className="clm-ai-agents-resize"
          aria-label={t('resizeHandle')}
          onPointerDown={startResize}
        />

        <header className="clm-ai-agents-header">
          <div className="min-w-0 flex items-start gap-2.5">
            <span className="clm-ai-agents-header-icon" aria-hidden>
              <SparklesIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className="clm-ai-agents-title">
                {showHistory
                  ? t('history')
                  : t('title')}
              </h2>
              <p className="clm-ai-agents-subtitle">
                {showHistory
                  ? t('historyEmpty')
                  : t('subtitle')}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              className="clm-ai-agents-icon-btn"
              aria-label={t('newChat')}
              title={t('newChat')}
              onClick={handleNewChat}
            >
              <PlusIcon className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              className="clm-ai-agents-icon-btn"
              aria-label={t('history')}
              title={t('history')}
              aria-pressed={showHistory}
              onClick={() => {
                void refreshThreads();
                setShowHistory((v) => !v);
              }}
            >
              <ClockIcon className="size-4" aria-hidden />
            </button>
            {onExpandFullPage ? (
              <button
                type="button"
                className="clm-ai-agents-icon-btn"
                aria-label={t('expandFullPage', {
                  defaultValue: 'Open full page',
                })}
                title={t('expandFullPage', { defaultValue: 'Open full page' })}
                onClick={onExpandFullPage}
              >
                <ArrowsPointingOutIcon className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>
        </header>

        <div className="clm-ai-agents-body">
          {showHistory ? (
            <AiAgentsHistoryList
              threads={historyThreads}
              loading={historyLoading}
              activeThreadId={threadId}
              showArchived={showArchived}
              onShowArchivedChange={setShowArchived}
              onBackToChat={() => setShowHistory(false)}
              onClearHistory={handleNewChat}
              onChange={setHistoryThreads}
              onSelect={(thread) => {
                void openAskAiThread(thread.id).then(() => setShowHistory(false));
              }}
            />
          ) : messages.length === 0 ? (
            <ul className="clm-ai-agents-list">
              {suggestedQuestions.map((q) => (
                <li key={q.id}>
                  <button
                    type="button"
                    className="clm-ai-agents-card"
                    onClick={() => ask(t(q.promptKey))}
                  >
                    <span className="clm-ai-agents-card-name">
                      {t(q.nameKey)}
                    </span>
                    <span className="clm-ai-agents-card-desc">
                      {t(q.descriptionKey)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="clm-ai-agents-chat">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    'clm-ai-agents-msg',
                    m.role === 'user'
                      ? 'clm-ai-agents-msg--user'
                      : 'clm-ai-agents-msg--agent',
                  )}
                >
                  {m.streaming && !m.text && !m.status ? (
                    <StreamingDots />
                  ) : m.role === 'user' ||
                    m.status ||
                    (m.text?.trim() ?? '') ? (
                  <div
                    className={cn(
                      'clm-ai-agents-bubble min-w-0',
                      m.role === 'user'
                        ? 'clm-ai-agents-bubble--user'
                        : 'clm-ai-agents-bubble--agent',
                    )}
                  >
                    {m.role === 'user' ? (
                      <p className="whitespace-pre-wrap text-xs leading-relaxed">
                        {m.text}
                      </p>
                    ) : m.status && !m.text ? (
                      <p className="text-xs italic text-slate-400">{m.status}</p>
                    ) : (
                      <>
                        <AgentMessageText text={m.text} />
                        <AskAiVisualView visual={m.visual} />
                      </>
                    )}
                  </div>
                  ) : null}
                </div>
              ))}
              <div ref={listEndRef} />
            </div>
          )}
        </div>

        <div className="clm-ai-agents-footer">
          {contextItems.length > 0 ? (
            <div
              className="clm-ai-agents-context-chips"
              aria-label={t('contextLabel')}
            >
              {contextItems.map((item) => (
                <span key={item.id} className="clm-ai-agents-context-chip">
                  <span className="clm-ai-agents-context-chip-kind">
                    {t(`contextKind.${item.kind}`)}
                  </span>
                  <span className="clm-ai-agents-context-chip-label">
                    {item.label}
                  </span>
                  <button
                    type="button"
                    className="clm-ai-agents-context-chip-remove"
                    aria-label={t('removeContext')}
                    onClick={() =>
                      setAskAiContextItems((prev) =>
                        prev.filter((c) => c.id !== item.id),
                      )
                    }
                  >
                    <XMarkIcon className="size-3" aria-hidden />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <form
            className="clm-ai-agents-composer"
            onSubmit={(e) => {
              e.preventDefault();
              ask(draft);
            }}
          >
            <AiAgentsContextPicker
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              selectedIds={contextIds}
              onPick={(item) =>
                setAskAiContextItems((prev) => withContextItem(prev, item))
              }
            />
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('inputPlaceholder')}
              className="clm-ai-agents-input"
              aria-label={t('inputPlaceholder')}
              disabled={isPending}
              maxLength={ASK_AI_MAX_MESSAGE_CHARS}
            />
            <button
              type="submit"
              className="clm-ai-agents-send"
              disabled={!draft.trim() || isPending}
              aria-label={t('send')}
            >
              <PaperAirplaneIcon className="size-4" aria-hidden />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
