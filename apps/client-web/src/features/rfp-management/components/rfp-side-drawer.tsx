import { useEffect, useState, type ReactNode } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '../../form-builder/lib/utils.js';
import { Button } from '../../form-builder/ui/button.js';

const SIZE_CLASS = {
  md: 'w-[min(100%-2rem,26.25rem)]',
  lg: 'w-[min(100%-2rem,42rem)]',
};

export function RfpSideDrawer({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
}) {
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

  return (
    <div className="fixed inset-0 z-50" role="presentation">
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
        aria-labelledby="rfp-side-drawer-title"
        className={cn(
          'absolute inset-y-6 end-6 flex flex-col overflow-hidden',
          SIZE_CLASS[size],
          'rounded-2xl border border-brand-border bg-clm-surface dark:bg-clm-surface shadow-2xl',
          'transition-transform duration-200 ease-out',
          visible ? 'translate-x-0 opacity-100' : 'translate-x-6 opacity-0',
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-brand-border bg-clm-surface px-4 py-3">
          <div className="min-w-0">
            <h2
              id="rfp-side-drawer-title"
              className="text-base font-semibold text-foreground"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 text-xs text-brand-muted">{description}</p>
            ) : null}
          </div>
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
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto bg-clm-surface p-4">{children}</div>
        {footer ? (
          <footer className="shrink-0 border-t border-brand-border bg-clm-surface px-4 py-3">
            {footer}
          </footer>
        ) : null}
      </aside>
    </div>
  );
}
