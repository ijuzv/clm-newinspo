import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEventHandler,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react';
import { createPortal } from 'react-dom';
import { claimOverlay } from '../../../lib/exclusive-overlay.js';
import { fieldChromeClass } from '../../../lib/field-styles.js';
import { cn } from '../lib/utils.js';

type PopoverCtx = {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  triggerRef: RefObject<HTMLSpanElement | null>;
};

const PopoverContext = createContext<PopoverCtx | null>(null);

type ContentCoords = {
  top?: number;
  bottom?: number;
  left: number;
};

export function Popover({
  children,
  open: openProp,
  onOpenChange,
}: {
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const open = openProp ?? uncontrolledOpen;
  const setOpen: Dispatch<SetStateAction<boolean>> = (next) => {
    const value = typeof next === 'function' ? next(open) : next;
    onOpenChange?.(value);
    if (openProp === undefined) setUncontrolledOpen(value);
  };

  useEffect(() => {
    if (!open) return;

    const close = () => {
      onOpenChange?.(false);
      if (openProp === undefined) setUncontrolledOpen(false);
    };

    const release = claimOverlay(close);

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      const inTrigger = target && triggerRef.current?.contains(target);
      const inContent =
        target instanceof Element && target.closest('[data-popover-content]');
      if (!inTrigger && !inContent) close();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      release();
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, openProp, onOpenChange]);

  return (
    <PopoverContext.Provider value={{ open, setOpen, triggerRef }}>
      {children}
    </PopoverContext.Provider>
  );
}

export function PopoverTrigger({
  asChild: _asChild,
  children,
  className,
}: {
  asChild?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const ctx = useContext(PopoverContext);
  if (!ctx) return <Fragment>{children}</Fragment>;

  return (
    <span
      ref={ctx.triggerRef}
      className={cn('inline-flex', className)}
      onClick={() => ctx.setOpen((v) => !v)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          ctx.setOpen((v) => !v);
        }
      }}
    >
      {children}
    </span>
  );
}

export function PopoverContent({
  className,
  children,
  align = 'start',
}: {
  className?: string;
  children: ReactNode;
  align?: 'start' | 'center' | 'end' | string;
}) {
  const ctx = useContext(PopoverContext);
  const [coords, setCoords] = useState<ContentCoords | null>(null);

  const updatePosition = useCallback(() => {
    const trigger = ctx?.triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const menuHeight = 280;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeTop = spaceBelow < menuHeight && rect.top > spaceBelow;

    let left = rect.left;
    if (align === 'end') left = rect.right - 280;
    if (align === 'center') left = rect.left + rect.width / 2 - 140;
    left = Math.min(Math.max(8, left), window.innerWidth - 288);

    setCoords(
      placeTop
        ? {
          bottom: window.innerHeight - rect.top + 8,
          left,
        }
        : { top: rect.bottom + 8, left },
    );
  }, [ctx?.triggerRef, align]);

  useLayoutEffect(() => {
    if (!ctx?.open) {
      setCoords(null);
      return;
    }
    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [ctx?.open, updatePosition]);

  if (!ctx?.open || !coords) return null;

  return createPortal(
    <div
      data-popover-content
      className={cn(
        'fixed z-[200] rounded-md border border-brand-border bg-clm-surface p-2 shadow-lg',
        className,
      )}
      style={{
        top: coords.top,
        bottom: coords.bottom,
        left: coords.left,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Local calendar yyyy-MM-dd — never toISOString (UTC shifts the day). */
function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parse yyyy-MM-dd as local midnight (new Date('yyyy-MM-dd') is UTC). */
function fromYmd(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function Calendar({
  mode: _mode,
  selected,
  onSelect,
  className,
  initialFocus: _initialFocus,
  disabled,
  min,
  max,
  onClick,
}: {
  mode?: string;
  selected?: Date | string;
  onSelect?: (date?: Date) => void;
  className?: string;
  initialFocus?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  onClick?: MouseEventHandler<HTMLInputElement>;
}) {
  const value =
    typeof selected === 'string'
      ? selected
      : selected
        ? toYmd(selected)
        : '';
  return (
    <input
      type="date"
      disabled={disabled}
      min={min}
      max={max}
      className={cn(
        'h-9 w-full cursor-pointer rounded-lg border border-brand-border bg-clm-surface px-3 text-sm text-brand-ink shadow-sm outline-none transition-all duration-200',
        fieldChromeClass,
        className,
      )}
      value={value}
      onClick={onClick}
      onChange={(e) =>
        onSelect?.(e.target.value ? fromYmd(e.target.value) : undefined)
      }
    />
  );
}
