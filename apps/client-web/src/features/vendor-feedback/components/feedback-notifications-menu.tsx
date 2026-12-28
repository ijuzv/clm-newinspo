import { useEffect, useId, useRef, useState } from 'react';
import { BellIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';

import { toast } from '../../form-builder/lib/toast.js';
import { cn } from '../../form-builder/lib/utils.js';
import { useProfileStore } from '../../../lib/profile/store.js';

import {
  resolveReviewerKey,
  usePendingFeedbackPrompts,
  useSubmitVendorFeedback,
} from '../api/queries.js';

import { FeedbackSubmitModal } from './feedback-submit-modal.js';

const DISMISSED_KEY = 'vf-feedback-prompt-dismissed';

function loadDismissed(): Set<string> {
  try {
    const raw = sessionStorage.getItem(DISMISSED_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function persistDismissed(ids: Set<string>) {
  sessionStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids]));
}

/** Top-nav bell + one-shot popup until dismissed; reopen from bell is full-screen. */
export function FeedbackNotificationsMenu() {
  const { t } = useTranslation();
  const profile = useProfileStore((s) => s.profile);
  const assignments = useProfileStore((s) => s.assignments);
  const profileId = profile?.id ?? '';
  const email = profile?.email ?? '';

  const { data: pending = [] } = usePendingFeedbackPrompts(profileId, email);
  const submit = useSubmitVendorFeedback();

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(loadDismissed);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const active = pending.find((p) => p.requestId === activeId) ?? null;
  const count = pending.length;

  // Auto-popup the next undismissed prompt once (queue).
  useEffect(() => {
    if (!profileId || activeId) return;
    const next = pending.find((p) => !dismissedIds.has(p.requestId));
    if (!next) return;
    setFullscreen(false);
    setActiveId(next.requestId);
  }, [profileId, pending, dismissedIds, activeId]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  function dismissActive() {
    if (!activeId) return;
    setDismissedIds((prev) => {
      const next = new Set(prev).add(activeId);
      persistDismissed(next);
      return next;
    });
    setActiveId(null);
  }

  function openFromBell(requestId: string) {
    setMenuOpen(false);
    setFullscreen(true);
    setActiveId(requestId);
  }

  async function handleSubmit(payload: {
    overallSatisfaction: number;
    vendorResponsiveness: number;
    areasOfConcern: string;
    comment: string;
  }) {
    if (!profile || !active) return;

    const reviewerId = resolveReviewerKey(profile.id, profile.email);
    const department = assignments[0]?.departmentName ?? '—';

    try {
      await submit.mutateAsync({
        requestId: active.requestId,
        reviewerId,
        reviewerName: profile.name,
        reviewerDepartment: department,
        ...payload,
      });
      toast.success(t('vendorFeedback:prompt.thanks'));
      setDismissedIds((prev) => {
        const next = new Set(prev).add(active.requestId);
        persistDismissed(next);
        return next;
      });
      setActiveId(null);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t('vendorFeedback:errors.saveFailed'),
      );
    }
  }

  if (!profileId) return null;

  return (
    <>
      {menuOpen ? (
        <div
          className="fixed inset-0 z-[55] bg-black/20"
          aria-hidden
          onClick={() => setMenuOpen(false)}
        />
      ) : null}

      <div ref={rootRef} className="relative z-[65]">
        <button
          type="button"
          className="clm-notifications-trigger"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-controls={menuId}
          aria-label={t('vendorFeedback:notifications.label', { count })}
          onClick={() => setMenuOpen((v) => !v)}
        >
          <BellIcon className="size-5" aria-hidden />
          {count > 0 ? (
            <span className="clm-notifications-badge" aria-hidden>
              {count > 9 ? '9+' : count}
            </span>
          ) : null}
        </button>

        {menuOpen ? (
          <div
            id={menuId}
            role="menu"
            className={cn(
              'clm-notifications-panel overflow-hidden border border-brand-border bg-clm-surface shadow-lg',
              // Mobile: viewport-anchored sheet (avoids clipping off the left edge)
              'fixed inset-x-3 top-[calc(var(--clm-shell-header-h)+0.5rem)] z-[70] flex max-h-[min(70dvh,calc(100dvh-var(--clm-shell-header-h)-1rem))] w-auto flex-col rounded-[var(--clm-radius)]',
              // md+: dropdown anchored to the bell
              'md:absolute md:inset-x-auto md:end-0 md:top-[calc(100%+0.5rem)] md:z-auto md:max-h-none md:w-[min(22rem,calc(100vw-1.5rem))] md:rounded-[var(--clm-radius-sm)]',
            )}
          >
            <div className="shrink-0 border-b border-brand-border px-3 py-2.5">
              <p className="text-sm font-semibold text-brand-ink">
                {t('vendorFeedback:notifications.title')}
              </p>
            </div>

            {count === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-brand-ink/55">
                {t('vendorFeedback:notifications.empty')}
              </p>
            ) : (
              <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1 md:max-h-[min(20rem,50vh)]">
                {pending.map((item) => (
                  <li key={item.requestId}>
                    <button
                      type="button"
                      role="menuitem"
                      className={cn(
                        'flex w-full min-w-0 cursor-pointer flex-col gap-0.5 px-3 py-3 text-start transition-colors sm:py-2.5',
                        'hover:bg-brand-hover focus-visible:bg-brand-hover focus-visible:outline-none',
                      )}
                      onClick={() => openFromBell(item.requestId)}
                    >
                      <span className="text-sm font-semibold leading-snug break-words text-brand-ink">
                        {item.title}
                      </span>
                      <span className="truncate text-xs text-brand-ink/65">
                        {item.vendorName}
                        {item.contractReference
                          ? ` · ${item.contractReference}`
                          : ''}
                      </span>
                      <span className="text-[0.6875rem] font-medium text-amber-800">
                        {t('vendorFeedback:prompt.due', {
                          date: item.dueDate,
                        })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      {active ? (
        <FeedbackSubmitModal
          key={`${active.requestId}-${fullscreen ? 'full' : 'lg'}`}
          prompt={active}
          size={fullscreen ? 'full' : 'lg'}
          onDismiss={dismissActive}
          onSubmit={handleSubmit}
          isPending={submit.isPending}
        />
      ) : null}
    </>
  );
}
