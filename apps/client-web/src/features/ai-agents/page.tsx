import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpIcon,
  ArrowsPointingInIcon,
  ArchiveBoxIcon,
  ClockIcon,
  PlusIcon,
  SparklesIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { useRouter } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { cn } from '../form-builder/lib/utils.js';
import { Page, PageBody, PageHeader } from '../../components/layout/page.js';
import { withContextItem } from './context/context.js';
import {
  filterAiAgentQuestions,
  AI_AGENTS_REOPEN_KEY,
  AI_AGENTS_RETURN_KEY,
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
import {
  AiAgentsHistoryList,
  PushPinIcon,
} from './history/history-list.js';
import { useAiChatHistory } from './history/use-history.js';
import { listAiHistoryThreads } from './history/api.js';

export function AskAiPage() {
  const { t, i18n } = useTranslation('aiAgents');
  const router = useRouter();
  const { canAny } = usePermissions();
  const suggestedQuestions = useMemo(
    () => filterAiAgentQuestions({ canAny }),
    [canAny],
  );
  const { turns, contextItems, threadId, isPending } = useAskAiConversation();
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const [contextOpen, setContextOpen] = useState(false);
  const [historyView, setHistoryView] = useState<
    'recents' | 'pinned' | 'archived' | null
  >(null);
  const [historyOverlayLoading, setHistoryOverlayLoading] = useState(false);
  const {
    threads: historyThreads,
    setThreads: setHistoryThreads,
    historyLoading,
  } = useAiChatHistory();

  const contextIds = useMemo(
    () => new Set(contextItems.map((c) => c.id)),
    [contextItems],
  );

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns, isPending]);

  // A chat opened from recents lands on its latest message.
  useEffect(() => {
    if (!turns.length) return;
    const id = window.requestAnimationFrame(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [threadId, turns.length]);

  useEffect(() => {
    if (!historyView) return;
    let cancelled = false;
    setHistoryOverlayLoading(true);
    // Do not render the previous collection under the newly selected heading
    // while the selected collection is loading.
    setHistoryThreads([]);

    void listAiHistoryThreads(historyView === 'archived')
      .then((threads) => {
        if (!cancelled) setHistoryThreads(threads);
      })
      .catch(() => {
        if (!cancelled) setHistoryThreads([]);
      })
      .finally(() => {
        if (!cancelled) setHistoryOverlayLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [historyView, setHistoryThreads]);

  useEffect(() => {
    const closeHistory = () => setHistoryView(null);
    const handleVisibilityChange = () => {
      if (document.hidden) closeHistory();
    };

    window.addEventListener('blur', closeHistory);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('blur', closeHistory);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  function handleNewChat() {
    resetAskAiConversation();
    setDraft('');
    setHistoryView(null);
  }

  function send(text: string) {
    if (!text.trim() || isPending) return;
    setDraft('');
    void sendAskAi(text, {
      locale: i18n.resolvedLanguage ?? i18n.language,
      cancelledText: t('chatCancelled'),
    });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(draft);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Page
        width="full"
        className="clm-page--viewport clm-ask-ai-page flex min-h-0 flex-1 flex-col overflow-hidden"
      >
      <PageHeader
        title={t('title', { defaultValue: 'Ask AI' })}
        description={t('subtitle')}
        icon={SparklesIcon}
        className="shrink-0 [&_.clm-page-description]:pb-2 [&_.clm-page-description]:text-[11px] [&_.clm-page-title]:text-base sm:[&_.clm-page-title]:text-lg"
        actions={
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              className="clm-ai-agents-icon-btn"
              aria-label={t('collapseToPanel')}
              title={t('collapseToPanel')}
              onClick={() => {
                sessionStorage.setItem(AI_AGENTS_REOPEN_KEY, '1');
                const back =
                  sessionStorage.getItem(AI_AGENTS_RETURN_KEY) || '/';
                router.history.push(back);
              }}
            >
              <ArrowsPointingInIcon className="size-4" aria-hidden />
            </button>
          </div>
        }
      />
      <PageBody className="relative flex min-h-0 flex-1 flex-col overflow-hidden !p-0">
        <div className="flex min-h-0 min-w-0 flex-1">
          {historyView ? (
            <button
              type="button"
              className="clm-ai-agents-history-backdrop"
              aria-label={t('close')}
              onClick={() => setHistoryView(null)}
            />
          ) : null}
          <nav className="clm-ai-agents-history-rail" aria-label={t('history')}>
            <button type="button" className="clm-ai-agents-history-rail-btn" aria-label={t('newChat')} data-tooltip={t('newChat')} onClick={handleNewChat}>
              <PlusIcon className="size-5" aria-hidden />
            </button>
            <button type="button" className="clm-ai-agents-history-rail-btn" aria-label={t('historyShowArchived')} data-tooltip={t('historyShowArchived')} aria-pressed={historyView === 'archived'} onClick={() => setHistoryView((view) => view === 'archived' ? null : 'archived')}>
              <ArchiveBoxIcon className="size-5" aria-hidden />
            </button>
            <button type="button" className="clm-ai-agents-history-rail-btn" aria-label={t('historyPinnedHeading')} data-tooltip={t('historyPinnedHeading')} aria-pressed={historyView === 'pinned'} onClick={() => setHistoryView((view) => view === 'pinned' ? null : 'pinned')}>
              <PushPinIcon className="clm-ai-agents-pushpin size-5" />
            </button>
            <button type="button" className="clm-ai-agents-history-rail-btn" aria-label={t('historyRecents')} data-tooltip={t('historyRecents')} aria-pressed={historyView === 'recents'} onClick={() => setHistoryView((view) => view === 'recents' ? null : 'recents')}>
              <ClockIcon className="size-5" aria-hidden />
            </button>
          </nav>
          {historyView ? (
            <aside className="clm-ai-agents-history-overlay">
              <AiAgentsHistoryList
                threads={historyView === 'pinned' ? historyThreads.filter((thread) => thread.isPinned) : historyView === 'recents' ? historyThreads.filter((thread) => !thread.isPinned) : historyThreads}
                loading={historyLoading || historyOverlayLoading}
                activeThreadId={threadId}
                showArchived={historyView === 'archived'}
                emptyMessage={
                  historyView === 'pinned'
                    ? t('historyPinnedEmpty')
                    : historyView === 'archived'
                      ? t('historyArchivedEmpty')
                      : t('historyEmpty')
                }
                onClearHistory={handleNewChat}
                onChange={setHistoryThreads}
                showActions={false}
                onSelect={(thread) => {
                  void openAskAiThread(thread.id).then(() => setHistoryView(null));
                }}
              />
            </aside>
          ) : null}
          <div className="clm-ask-ai-page__surface">
            <div className="clm-ask-ai-page__messages flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto scrollbar-none px-1 pb-2 pt-0">
              {turns.length === 0 ? (
              <div className="mx-auto w-full max-w-3xl space-y-4 pt-6">
                <p className="clm-ai-agents-chat-hint text-center">
                  {t('chatEmptyHint')}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {suggestedQuestions.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      className="clm-ai-agents-card"
                      onClick={() => send(t(q.promptKey))}
                    >
                      <span className="clm-ai-agents-card-name">
                        {t(q.nameKey)}
                      </span>
                      <span className="clm-ai-agents-card-desc">
                        {t(q.descriptionKey)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
                {turns.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'flex w-full min-w-0 flex-col gap-2',
                      m.role === 'user' ? 'items-end' : 'items-start',
                    )}
                  >
                    {m.streaming && !m.text && !m.status ? (
                      <StreamingDots />
                    ) : m.role === 'user' ||
                      m.status ||
                      (m.text?.trim() ?? '') ? (
                    <div
                      className={cn(
                        'clm-ai-agents-bubble min-w-0 max-w-[85%]',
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
                        <p className="text-xs italic text-[var(--clm-ink-muted)]">
                          {m.status}
                        </p>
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
              </div>
            )}
            <div ref={scrollEndRef} />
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
              onSubmit={onSubmit}
            >
              <AiAgentsContextPicker
                open={contextOpen}
                onOpenChange={setContextOpen}
                selectedIds={contextIds}
                onPick={(item) =>
                  setAskAiContextItems((prev) => withContextItem(prev, item))
                }
              />
              <input
                className="clm-ai-agents-input min-h-[2.5rem] py-2"
                placeholder={t('inputPlaceholder')}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={isPending}
                maxLength={ASK_AI_MAX_MESSAGE_CHARS}
                aria-label={t('inputPlaceholder')}
              />
              <button
                type="submit"
                className="clm-ai-agents-send"
                disabled={!draft.trim() || isPending}
                aria-label={t('send')}
              >
                <ArrowUpIcon className="size-4" />
              </button>
            </form>
            </div>
          </div>
        </div>
      </PageBody>
    </Page>
    </div>
  );
}
