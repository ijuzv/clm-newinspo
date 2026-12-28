import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '../../form-builder/lib/utils.js';
import { Button } from '../../form-builder/ui/button.js';

type Props = {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  labelledBy?: string;
  /** md ≈ 420px (default), lg ≈ 640px, xl ≈ 800px */
  size?: 'md' | 'lg' | 'xl';
  /** Optional actions rendered left of the close button (contracts-style header). */
  headerActions?: React.ReactNode;
};

const WIDTH: Record<NonNullable<Props['size']>, string> = {
  md: 'w-[min(100%-3rem,26.25rem)]',
  lg: 'w-[min(100%-2rem,40rem)]',
  xl: 'w-[min(100%-1.5rem,50rem)]',
};

/** Right inset drawer with backdrop + open/close transition. */
export function ContractSideDrawer({
  open,
  title,
  description,
  onClose,
  children,
  labelledBy = 'contract-side-drawer-title',
  size = 'md',
  headerActions,
}: Props): React.ReactElement | null {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), 220);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted) return null;

  // Portal to body so fixed inset-0 covers the full viewport. Nested under
  // .clm-shell-main / scroll regions, fixed can be clipped and leave a bottom gap.
  return createPortal(
    <div className="fixed inset-0 z-[100]" role="presentation">
      <button
        type="button"
        className={cn(
          'absolute inset-0 bg-black/40 transition-opacity duration-200 dark:bg-black/70',
          visible ? 'opacity-100' : 'opacity-0',
        )}
        aria-label="Close"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={cn(
          'absolute inset-y-4 end-4 flex flex-col overflow-hidden sm:inset-y-6 sm:end-6',
          WIDTH[size],
          'rounded-2xl border border-brand-border !bg-clm-surface dark:!bg-clm-surface shadow-2xl',
          'transition-transform duration-200 ease-out',
          visible ? 'translate-x-0' : 'translate-x-6',
          visible ? 'opacity-100' : 'opacity-0',
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-brand-border bg-clm-surface px-4 py-3">
          <div className="min-w-0">
            <h2
              id={labelledBy}
              className="text-base font-semibold text-foreground"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 text-xs text-brand-muted">{description}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerActions}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 shrink-0"
              onClick={onClose}
              aria-label="Close"
            >
              <XMarkIcon className="h-5 w-5" aria-hidden />
            </Button>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-visible bg-clm-surface p-4 ps-5 scrollbar-none">
          {children}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
