import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckIcon,
  ChevronDownIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { claimOverlay } from '../../../../lib/exclusive-overlay.js';
import { fieldChromeClass } from '../../../../lib/field-styles.js';
import { NdaVerifiedIcon } from '../../../vendor-management/components/nda-verified-badge.js';
import React from 'react';

export type MultiSelectOption = {
  value: string;
  label: string;
  /** Legacy alias — prefer `value`. */
  id?: string;
  /** Vendor NDA approved. Renders a check beside the name. */
  verified?: boolean;
};

type MultiSelectProps = {
  options: MultiSelectOption[];
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  className?: string;
  maxVisibleChips?: number;
  /** @deprecated Auto-detected from modal ancestry. Kept for call-site compat. */
  menuLayer?: 'modal';
};

type MenuPos = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
};

const MENU_MAX_HEIGHT = 224; // max-h-56
const MENU_GAP = 4;
const VIEW_PAD = 8;

/**
 * Portal into HeroUI/RAC modal dialogs so the focus trap treats the menu as
 * inside the modal (and escapes Modal.Body overflow — Safari iOS clips fixed
 * menus under overflow:auto). Do NOT use generic [role=dialog].
 */
function resolveSelectPortalRoot(
  trigger: HTMLElement | null,
): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const dialog = trigger?.closest<HTMLElement>('[data-slot="modal-dialog"]');
  return dialog ?? document.body;
}

function computeMenuPos(trigger: HTMLElement): MenuPos {
  const rect = trigger.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP - VIEW_PAD;
  const spaceAbove = rect.top - MENU_GAP - VIEW_PAD;
  const placeBelow =
    spaceBelow >= Math.min(MENU_MAX_HEIGHT, 140) || spaceBelow >= spaceAbove;

  const maxHeight = Math.max(
    120,
    Math.min(MENU_MAX_HEIGHT, placeBelow ? spaceBelow : spaceAbove),
  );

  const width = Math.min(rect.width, window.innerWidth - VIEW_PAD * 2);
  let left = rect.left;
  if (left + width > window.innerWidth - VIEW_PAD) {
    left = window.innerWidth - VIEW_PAD - width;
  }
  if (left < VIEW_PAD) left = VIEW_PAD;

  if (placeBelow) {
    return { top: rect.bottom + MENU_GAP, left, width, maxHeight };
  }
  return {
    bottom: window.innerHeight - rect.top + MENU_GAP,
    left,
    width,
    maxHeight,
  };
}

export function MultiSelect({
  options,
  value,
  onChange,
  placeholder,
  searchable = false,
  disabled = false,
  className = '',
  maxVisibleChips = 2,
}: MultiSelectProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuPos, setMenuPos] = useState<MenuPos | null>(null);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const resolvedOptions = useMemo(
    () =>
      options.map((o) => ({
        value: o.value || o.id || '',
        label: o.label,
        verified: o.verified,
      })),
    [options],
  );

  const selected = useMemo(() => {
    const map = new Map(resolvedOptions.map((o) => [o.value, o]));
    return value.map((v) => ({
      value: v,
      label: map.get(v)?.label ?? v,
      verified: map.get(v)?.verified,
    }));
  }, [resolvedOptions, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return resolvedOptions;
    return resolvedOptions.filter((o) => o.label.toLowerCase().includes(q));
  }, [resolvedOptions, query, searchable]);

  const visible = selected.slice(0, maxVisibleChips);
  const overflow = Math.max(0, selected.length - maxVisibleChips);

  function updateMenuPos() {
    const el = triggerRef.current;
    if (!el) return;
    setMenuPos(computeMenuPos(el));
  }

  function closeMenu() {
    setOpen(false);
    setQuery('');
  }

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      setPortalRoot(null);
      return;
    }
    setPortalRoot(resolveSelectPortalRoot(triggerRef.current));
    updateMenuPos();
  }, [open]);

  useEffect(() => {
    if (!open || !searchable) return;

    // Skip autofocus on touch / coarse pointers (mobile + tablet).
    // Clicking the input still focuses normally.
    const canHoverFine = window.matchMedia(
      '(hover: hover) and (pointer: fine)',
    ).matches;
    if (!canHoverFine) return;

    const id = window.requestAnimationFrame(() => {
      searchRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, searchable]);

  useEffect(() => {
    if (!open) return;

    const release = claimOverlay(() => {
      setOpen(false);
      setQuery('');
    });

    function onDocPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      closeMenu();
    }

    function onReposition() {
      updateMenuPos();
    }

    const timer = window.setTimeout(() => {
      document.addEventListener('pointerdown', onDocPointerDown, true);
    }, 0);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      release();
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open]);

  function toggle(val: string) {
    if (disabled) return;
    if (value.includes(val)) onChange(value.filter((v) => v !== val));
    else onChange([...value, val]);
  }

  function remove(val: string) {
    if (disabled) return;
    onChange(value.filter((v) => v !== val));
  }

  const menuPanel = (
    <>
      {searchable ? (
        <div className="border-brand-border sticky top-0 z-10 border-b bg-clm-surface dark:bg-clm-surface p-2">
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('userManagement:search')}
            className={`clm-search-input h-8 w-full rounded-full border border-brand-border bg-clm-surface px-3 text-base text-foreground outline-none sm:text-sm ${fieldChromeClass}`}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
      <ul className="py-1" role="listbox">
        {filtered.length === 0 ? (
          <li className="text-brand-ink/45 px-3 py-2 text-sm">—</li>
        ) : null}
        {filtered.map((opt) => {
          const checked = value.includes(opt.value);
          return (
            <li key={opt.value}>
              <button
                type="button"
                role="option"
                aria-selected={checked}
                className="hover:!bg-gray-100 dark:hover:!bg-gray-900 flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-start text-sm"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggle(opt.value);
                }}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                <span
                  className={`inline-flex size-4 shrink-0 items-center justify-center rounded border ${checked
                    ? 'border-blue-300 bg-blue-50 text-blue-500 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                    : 'border-brand-border bg-clm-surface dark:bg-clm-surface'
                    }`}
                >
                  {checked ? <CheckIcon className="size-3" /> : null}
                </span>
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <span className="truncate">{opt.label}</span>
                  {opt.verified ? <NdaVerifiedIcon /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );

  const menuShellClass =
    'border-brand-border fixed z-[1200] overflow-auto scrollbar-thin scrollbar-thumb-gray-300 dark:scrollbar-thumb-gray-700 scrollbar-track-gray-100 dark:scrollbar-track-gray-900 rounded-xl border !bg-clm-surface dark:!bg-clm-surface shadow-xl';

  const menuShellProps = {
    ref: menuRef,
    'data-multiselect-menu': '',
    className: menuShellClass,
    style: menuPos
      ? {
        top: menuPos.top,
        bottom: menuPos.bottom,
        left: menuPos.left,
        width: menuPos.width,
        maxHeight: menuPos.maxHeight,
      }
      : undefined,
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  } as const;

  const portalMenu =
    open && menuPos && portalRoot
      ? createPortal(<div {...menuShellProps}>{menuPanel}</div>, portalRoot)
      : null;

  return (
    <div ref={rootRef} className={`relative w-full ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (disabled) return;
          if (open) closeMenu();
          else setOpen(true);
        }}
        className="border-brand-border !bg-clm-surface hover:border-brand/40 focus:border-brand relative flex min-h-9 w-full cursor-pointer items-center gap-1 rounded-lg border pe-8 ps-3 text-start text-sm outline-none transition-colors disabled:cursor-not-allowed disabled:border-brand-border/70 disabled:!bg-brand-hover disabled:text-brand-ink/45 disabled:opacity-100 disabled:hover:border-brand-border/70"
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1 py-1">
          {selected.length === 0 ? (
            <span className="text-brand-ink/45">{placeholder ?? '—'}</span>
          ) : null}
          {visible.map((item) => (
            <span
              key={item.value}
              className="bg-gray-100 dark:bg-gray-700 inline-flex max-w-[9rem] items-center gap-1 rounded-full px-2 py-0.5 text-xs"
            >
              <span className="inline-flex min-w-0 items-center gap-1">
                <span className="truncate">{item.label}</span>
                {item.verified ? <NdaVerifiedIcon /> : null}
              </span>
              <span
                role="button"
                tabIndex={0}
                aria-label={t('userManagement:actions.removeRow')}
                className="bg-red-100 text-red-500 inline-flex rounded-full p-0.5"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  remove(item.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    remove(item.value);
                  }
                }}
              >
                <XMarkIcon className="size-3" />
              </span>
            </span>
          ))}
          {overflow > 0 ? (
            <span className="bg-gray-100 dark:bg-clm-surface inline-flex rounded-full px-2 py-0.5 text-xs">
              +{overflow}
            </span>
          ) : null}
        </span>
        <ChevronDownIcon className="text-gray-500 pointer-events-none absolute end-2.5 size-4" />
      </button>
      {portalMenu}
    </div>
  );
}
