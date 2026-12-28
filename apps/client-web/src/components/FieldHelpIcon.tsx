import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from '../features/form-builder/components/icons.js';
import { cn } from '../features/form-builder/lib/utils.js';
import {
  computeHelpTipCoords,
  HELP_TIP_PANEL_CLASS,
  type HelpTipCoords,
} from '../lib/help-tip-position.js';

interface FieldHelpIconProps {
  /** Accessible name; also shown in the panel when `children` is omitted. */
  text: string;
  /** Optional rich panel body (e.g. structured Always / Until rows). */
  children?: ReactNode;
  className?: string;
}

export function FieldHelpIcon({ text, children, className }: FieldHelpIconProps) {
  const tipId = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<HelpTipCoords | null>(null);

  const updateCoords = () => {
    const el = rootRef.current;
    if (!el) return;
    setCoords(computeHelpTipCoords(el.getBoundingClientRect()));
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updateCoords();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      const tip = document.getElementById(tipId);
      if (target && tip?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onReposition = () => updateCoords();

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, tipId]);

  const tipStyle: CSSProperties | undefined = coords
    ? {
        top: coords.top,
        left: coords.left,
        width: coords.width,
        maxHeight: coords.maxHeight,
      }
    : undefined;

  const tipBody = (
    <>
      {children ?? (
        <p className="text-[0.6875rem] leading-relaxed text-brand-ink/70 sm:text-xs dark:text-brand-ink/45">
          {text}
        </p>
      )}
    </>
  );

  return (
    <span
      ref={rootRef}
      className={cn('group/help relative inline-flex', className)}
    >
      <button
        type="button"
        tabIndex={0}
        aria-label={text}
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        className={cn(
          'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
          'text-brand-muted transition-colors',
          'hover:bg-brand-hover hover:text-foreground',
          'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
          open && 'bg-brand-hover text-foreground',
        )}
        onClick={() => setOpen((v) => !v)}
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden />
      </button>

      {/* Desktop hover: in-flow panel */}
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute z-50 hidden text-start',
          HELP_TIP_PANEL_CLASS,
          'w-[min(100vw-1.5rem,14rem)] sm:w-[min(100vw-2rem,16rem)] md:w-72 lg:w-80',
          'max-h-[min(40vh,16rem)] overflow-y-auto sm:max-h-[min(50vh,20rem)]',
          'invisible opacity-0 transition-opacity duration-150',
          '[@media(hover:hover)_and_(pointer:fine)]:block',
          '[@media(hover:hover)_and_(pointer:fine)]:bottom-full',
          '[@media(hover:hover)_and_(pointer:fine)]:start-0',
          '[@media(hover:hover)_and_(pointer:fine)]:mb-1.5',
          '[@media(hover:hover)_and_(pointer:fine)]:top-auto',
          '[@media(hover:hover)_and_(pointer:fine)]:group-hover/help:visible',
          '[@media(hover:hover)_and_(pointer:fine)]:group-hover/help:opacity-100',
        )}
      >
        {tipBody}
      </span>

      {/* Tap / click: portaled fixed panel */}
      {open && coords && typeof document !== 'undefined'
        ? createPortal(
            <span
              id={tipId}
              role="tooltip"
              style={tipStyle}
              className={cn('fixed z-[1300] overflow-y-auto', HELP_TIP_PANEL_CLASS)}
            >
              {tipBody}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
