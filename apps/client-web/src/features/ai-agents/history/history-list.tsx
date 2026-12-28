import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArchiveBoxIcon,
  ArrowLeftIcon,
  EllipsisHorizontalIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../../form-builder/lib/utils.js';
import {
  clearAiHistory,
  listAiHistoryThreads,
  patchAiHistoryThread,
  softDeleteAiHistoryThread,
  type AiHistoryThread,
} from './api.js';

type Props = {
  threads: AiHistoryThread[];
  activeThreadId?: string | null;
  onSelect: (thread: AiHistoryThread) => void;
  onChange: (threads: AiHistoryThread[]) => void;
  onClearHistory?: () => void;
  onNewChat?: () => void;
  onBackToChat?: () => void;
  loading?: boolean;
  showArchived?: boolean;
  onShowArchivedChange?: (archived: boolean) => void;
  showActions?: boolean;
  emptyMessage?: string;
};

const INITIAL_RECENT_THREADS = 15;
const RECENT_THREADS_INCREMENT = 10;

/** Pushpin matching the supplied reference, kept local to avoid a new runtime dependency. */
export function PushPinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 17v5" />
      <path d="M9 3h6l1 7 2 2v2H6v-2l2-2z" />
    </svg>
  );
}

function sortThreads(threads: AiHistoryThread[]): AiHistoryThread[] {
  return [...threads].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

function ThreadMenu({
  thread,
  archived,
  threads,
  onRename,
  onChange,
}: {
  thread: AiHistoryThread;
  archived: boolean;
  threads: AiHistoryThread[];
  onRename: () => void;
  onChange: (threads: AiHistoryThread[]) => void;
}) {
  const { t } = useTranslation('aiAgents');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
    opensUp: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (
        !rootRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  function toggleMenu() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuHeight = 160;
    const menuWidth = 152;
    const rtl = document.documentElement.dir === 'rtl';
    setMenuPosition({
      top: rect.top,
      left: rtl
        ? Math.max(8, rect.left - menuWidth - 4)
        : Math.min(window.innerWidth - menuWidth - 8, rect.right + 4),
      opensUp: rect.top + menuHeight > window.innerHeight - 8,
    });
    setOpen(true);
  }

  async function refresh() {
    onChange(sortThreads(await listAiHistoryThreads(archived)));
  }

  async function run(
    action: () => Promise<unknown>,
    local?: Partial<AiHistoryThread>,
    removeFromCurrentList = false,
  ) {
    setOpen(false);
    if (removeFromCurrentList) {
      onChange(threads.filter((t) => t.id !== thread.id));
    } else if (local) {
      onChange(
        sortThreads(
          threads.map((t) => (t.id === thread.id ? { ...t, ...local } : t)),
        ),
      );
    }
    await action();
    await refresh();
  }

  return (
    <div
      ref={rootRef}
      className="clm-ai-agents-history-item-menu shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        className="clm-ai-agents-icon-btn clm-ai-agents-history-item-menu-btn"
        aria-label={t('historyMore')}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          toggleMenu();
        }}
      >
        <EllipsisHorizontalIcon className="size-4" aria-hidden />
      </button>
      {open && menuPosition
        ? createPortal(
        <ul
          ref={menuRef}
          className="clm-ai-agents-history-menu clm-ai-agents-history-menu--portal"
          role="menu"
          style={{
            top: menuPosition.top,
            left: menuPosition.left,
            transform: menuPosition.opensUp ? 'translateY(calc(-100% - 0.5rem))' : undefined,
          }}
        >
          {!archived ? (
            <li role="none">
              <button
                type="button"
                role="menuitem"
                className="clm-ai-agents-history-menu-item"
                onClick={() =>
                  void run(
                    () =>
                      patchAiHistoryThread(thread.id, {
                        isPinned: !thread.isPinned,
                      }),
                    { isPinned: !thread.isPinned },
                  )
                }
              >
                <PushPinIcon className="clm-ai-agents-pushpin size-3.5" />
                {thread.isPinned ? t('historyUnpin') : t('historyPin')}
              </button>
            </li>
          ) : null}
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="clm-ai-agents-history-menu-item"
              onClick={() => {
                void run(() =>
                  patchAiHistoryThread(thread.id, {
                    isArchived: !thread.isArchived,
                    // An archived chat belongs only in the archived collection.
                    isPinned: false,
                  }),
                  {
                    isArchived: !thread.isArchived,
                    isPinned: false,
                  },
                  true,
                );
              }}
            >
              <ArchiveBoxIcon className="size-3.5" aria-hidden />
              {thread.isArchived ? t('historyUnarchive') : t('historyArchive')}
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="clm-ai-agents-history-menu-item"
              onClick={() => {
                setOpen(false);
                onRename();
              }}
            >
              <PencilSquareIcon className="size-3.5" aria-hidden />
              {t('historyRename')}
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="clm-ai-agents-history-menu-item clm-ai-agents-history-menu-item--danger"
              onClick={() => void run(() => softDeleteAiHistoryThread(thread.id))}
            >
              <TrashIcon className="size-3.5" aria-hidden />
              {t('historyDelete')}
            </button>
          </li>
        </ul>,
        document.body,
      )
        : null}
    </div>
  );
}

export function AiAgentsHistoryList({
  threads,
  activeThreadId,
  onSelect,
  onChange,
  onClearHistory,
  onNewChat,
  onBackToChat,
  loading,
  showArchived = false,
  onShowArchivedChange,
  showActions = true,
  emptyMessage,
}: Props) {
  const { t } = useTranslation('aiAgents');
  const [clearing, setClearing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [recentLimit, setRecentLimit] = useState(INITIAL_RECENT_THREADS);
  const pinnedThreads = showArchived
    ? []
    : threads.filter((thread) => thread.isPinned);
  const recentThreads = showArchived
    ? threads
    : threads.filter((thread) => !thread.isPinned);
  const visibleRecentThreads = showArchived
    ? recentThreads
    : recentThreads.slice(0, recentLimit);

  async function saveTitle(thread: AiHistoryThread) {
    const next = titleDraft.trim();
    setEditingId(null);
    if (next === (thread.title ?? '').trim()) return;
    onChange(
      sortThreads(
        threads.map((t) =>
          t.id === thread.id ? { ...t, title: next || null } : t,
        ),
      ),
    );
    await patchAiHistoryThread(thread.id, { title: next || undefined });
    onChange(sortThreads(await listAiHistoryThreads(showArchived)));
  }

  if (loading) {
    return (
      <p className="clm-ai-agents-chat-hint px-2 py-2">{t('historyLoading')}</p>
    );
  }

  const renderThreads = (items: AiHistoryThread[]) =>
    items.map((thread) => {
      const title = thread.title?.trim() || t('historyUntitled');
      const editing = editingId === thread.id;

      return (
        <li key={thread.id} className="clm-ai-agents-history-item-wrap">
          <div
            className={cn(
              'clm-ai-agents-history-item group',
              activeThreadId === thread.id &&
                'clm-ai-agents-history-item--active',
              thread.isPinned && 'clm-ai-agents-history-item--pinned',
            )}
          >
            {editing ? (
              <input
                autoFocus
                className="clm-ai-agents-history-rename-inline"
                value={titleDraft}
                aria-label={t('historyRename')}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void saveTitle(thread);
                  }
                  if (e.key === 'Escape') {
                    setEditingId(null);
                    setTitleDraft(thread.title ?? '');
                  }
                }}
                onBlur={() => void saveTitle(thread)}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <>
                <button
                  type="button"
                  className="clm-ai-agents-history-item-btn"
                  title={title}
                  onClick={() => onSelect(thread)}
                >
                  {thread.isPinned ? (
                    <PushPinIcon className="clm-ai-agents-pushpin size-3.5 shrink-0 text-[var(--clm-brand)]" />
                  ) : null}
                  <span className="truncate">{title}</span>
                </button>
                <ThreadMenu
                  thread={thread}
                  archived={showArchived}
                  threads={threads}
                  onRename={() => {
                    setTitleDraft(thread.title ?? '');
                    setEditingId(thread.id);
                  }}
                  onChange={onChange}
                />
              </>
            )}
          </div>
        </li>
      );
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {showActions ? <nav className="clm-ai-agents-history-actions" aria-label={t('history')}>
        {onNewChat && !showArchived ? (
          <button
            type="button"
            className="clm-ai-agents-history-action"
            onClick={onNewChat}
          >
            <PlusIcon className="size-4 shrink-0" aria-hidden />
            {t('newChat')}
          </button>
        ) : null}
        {onBackToChat && !showArchived ? (
          <button
            type="button"
            className="clm-ai-agents-history-action"
            onClick={onBackToChat}
          >
            <ArrowLeftIcon className="size-4 shrink-0" aria-hidden />
            {t('historyBackToChats')}
          </button>
        ) : null}
        {onShowArchivedChange && showArchived ? (
          <button
            type="button"
            className="clm-ai-agents-history-action"
            onClick={() => onShowArchivedChange(false)}
          >
            <ArrowLeftIcon className="size-4 shrink-0" aria-hidden />
            {t('historyBackToChats')}
          </button>
        ) : null}
        {onShowArchivedChange && !showArchived ? (
          <button
            type="button"
            className="clm-ai-agents-history-action"
            onClick={() => onShowArchivedChange(true)}
          >
            <ArchiveBoxIcon className="size-4 shrink-0" aria-hidden />
            {t('historyShowArchived')}
          </button>
        ) : null}
        {threads.length > 0 && !showArchived ? (
          <button
            type="button"
            className="clm-ai-agents-history-action clm-ai-agents-history-action--danger"
            disabled={clearing}
            onClick={() => {
              setClearing(true);
              void clearAiHistory()
                .then(() => {
                  onChange([]);
                  onClearHistory?.();
                })
                .finally(() => setClearing(false));
            }}
          >
            <TrashIcon className="size-4 shrink-0" aria-hidden />
            {t('historyClear')}
          </button>
        ) : null}
      </nav> : null}

      {!threads.length ? (
        <p className="clm-ai-agents-chat-hint px-2 py-1">
          {emptyMessage ?? t('historyEmpty')}
        </p>
      ) : (
        <div className="clm-ai-agents-history-list">
          {pinnedThreads.length ? (
            <>
              <p className="clm-ai-agents-history-section-label">{t('historyPinnedHeading')}</p>
              <ul>{renderThreads(pinnedThreads)}</ul>
            </>
          ) : null}
          {recentThreads.length ? (
            <>
              <p className="clm-ai-agents-history-section-label">
                {showArchived ? t('historyArchivedHeading') : t('historyRecents')}
              </p>
              <ul>{renderThreads(visibleRecentThreads)}</ul>
              {!showArchived && recentThreads.length > recentLimit ? (
                <button
                  type="button"
                  className="clm-ai-agents-history-action"
                  onClick={() =>
                    setRecentLimit((current) =>
                      Math.min(
                        recentThreads.length,
                        current + RECENT_THREADS_INCREMENT,
                      ),
                    )
                  }
                >
                  {t('historyLoadMore')}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
