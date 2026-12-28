import {
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { claimOverlay } from '../../../lib/exclusive-overlay.js';
import { fieldChromeClass } from '../../../lib/field-styles.js';
import { cn } from '../lib/utils.js';

type Placement = 'bottom' | 'top';

type SelectCtx = {
  value?: string;
  onValueChange?: (value: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  disabled: boolean;
  valueColor?: string;
  triggerRef: RefObject<HTMLButtonElement | null>;
  getLabel: (value: string) => string | undefined;
  registerLabel: (value: string, label: string) => void;
};

const SelectContext = createContext<SelectCtx | null>(null);

/** Above HeroUI modal chrome; keep after `className` so callers can't undercut it. */
const SELECT_MENU_LAYER = 'z-[1200]';

/** Flatten SelectItem children to plain text for the trigger label. */
function reactNodeToText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(reactNodeToText).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return reactNodeToText(node.props.children);
  }
  return '';
}

function stopOverlayPropagation(event: {
  stopPropagation: () => void;
}) {
  event.stopPropagation();
}

/**
 * Portal into HeroUI/RAC modal dialogs so the focus trap treats the menu as
 * inside the modal. Do NOT use generic [role=dialog] — side drawers also use
 * that role with overflow/transform and would clip fixed menus.
 */
function resolveSelectPortalRoot(
  trigger: HTMLElement | null,
): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const dialog = trigger?.closest<HTMLElement>('[data-slot="modal-dialog"]');
  return dialog ?? document.body;
}

export function Select({
  value,
  onValueChange,
  disabled,
  valueColor,
  children,
}: {
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  /** Colour for the selected value in the trigger (and selected option indicator). */
  valueColor?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const triggerRef = useRef<HTMLButtonElement>(null);

  const registerLabel = useCallback((optionValue: string, label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    setLabels((prev) =>
      prev[optionValue] === trimmed
        ? prev
        : { ...prev, [optionValue]: trimmed },
    );
  }, []);

  const getLabel = useCallback(
    (optionValue: string) => labels[optionValue],
    [labels],
  );

  const setOpenGuarded = useCallback(
    (next: boolean) => {
      if (disabled) {
        setOpen(false);
        return;
      }
      setOpen(next);
    },
    [disabled],
  );

  const ctx = useMemo(
    () => ({
      value,
      onValueChange: disabled ? undefined : onValueChange,
      open: disabled ? false : open,
      setOpen: setOpenGuarded,
      disabled: Boolean(disabled),
      valueColor,
      triggerRef,
      getLabel,
      registerLabel,
    }),
    [
      value,
      onValueChange,
      open,
      disabled,
      valueColor,
      setOpenGuarded,
      getLabel,
      registerLabel,
    ],
  );

  useEffect(() => {
    if (!open) return;

    const release = claimOverlay(() => setOpen(false));

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      const inTrigger = target && triggerRef.current?.contains(target);
      const inContent =
        target instanceof Element && target.closest('[data-select-content]');
      if (!inTrigger && !inContent) setOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      release();
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <SelectContext.Provider value={ctx}>
      <div className="relative w-full">{children}</div>
    </SelectContext.Provider>
  );
}

export function SelectTrigger({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLButtonElement>) {
  const ctx = useContext(SelectContext);
  const disabled = Boolean(ctx?.disabled);
  return (
    <button
      ref={ctx?.triggerRef}
      type="button"
      disabled={disabled}
      aria-expanded={ctx?.open}
      aria-haspopup="listbox"
      className={cn(
        'group flex h-10 w-full items-center justify-between gap-2 rounded-lg border bg-clm-surface px-3 py-1 text-sm text-brand-ink shadow-sm outline-none transition-all duration-200',
        'border-brand-border',
        fieldChromeClass,
        ctx?.open &&
          !disabled &&
          'border-brand shadow-sm ring-2 ring-brand/20',
        className,
      )}
      {...props}
      onPointerDown={(e) => {
        stopOverlayPropagation(e);
        props.onPointerDown?.(e);
      }}
      onMouseDown={(e) => {
        stopOverlayPropagation(e);
        props.onMouseDown?.(e);
      }}
      onClick={(e) => {
        stopOverlayPropagation(e);
        props.onClick?.(e);
        if (disabled) return;
        ctx?.setOpen(!ctx.open);
      }}
    >
      <span className="flex min-w-0 flex-1 items-center overflow-hidden text-left">{children}</span>
      <span
        className={cn(
          'flex h-4 w-4 shrink-0 items-center justify-center rounded-lg bg-brand-hover text-brand-ink/45 transition-all duration-200',
          !disabled && 'group-hover:bg-brand-border/80 group-hover:text-brand-ink/80',
          ctx?.open && !disabled && 'rotate-180 bg-primary/10 text-primary',
          disabled && 'bg-brand-hover text-brand-ink/35',
        )}
      >
        <ChevronDownIcon className="h-3.5 w-3.5" />
      </span>
    </button>
  );
}

export function SelectValue({
  placeholder,
  displayValue,
}: {
  placeholder?: string;
  displayValue?: ReactNode;
}) {
  const ctx = useContext(SelectContext);
  const hasValue = Boolean(ctx?.value);
  const resolved =
    hasValue && ctx?.value
      ? (displayValue ?? ctx.getLabel(ctx.value) ?? ctx.value)
      : undefined;
  const shown = hasValue ? resolved : placeholder;
  return (
    <span
      className={cn(
        'block min-w-0 max-w-full',
        typeof shown === 'string' && 'truncate',
        !hasValue && 'text-brand-ink/45',
        hasValue && 'font-medium',
        ctx?.disabled && 'text-brand-ink/45',
      )}
    >
      {shown}
    </span>
  );
}

type ContentCoords = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
};

export function SelectContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ctx = useContext(SelectContext);
  const [coords, setCoords] = useState<ContentCoords | null>(null);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);

  const updatePosition = useCallback(() => {
    const trigger = ctx?.triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const menuHeight = 280;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: Placement =
      spaceBelow < menuHeight && rect.top > spaceBelow ? 'top' : 'bottom';

    setCoords(
      placement === 'bottom'
        ? { top: rect.bottom + 8, left: rect.left, width: rect.width }
        : {
          bottom: window.innerHeight - rect.top + 8,
          left: rect.left,
          width: rect.width,
        },
    );
    setPortalRoot(resolveSelectPortalRoot(trigger));
  }, [ctx?.triggerRef]);

  useLayoutEffect(() => {
    if (!ctx?.open) {
      setCoords(null);
      setPortalRoot(null);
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

  return (
    <>
      {/* Mount items while closed so SelectValue can resolve labels before first open. */}
      {!ctx?.open ? (
        <div className="hidden" aria-hidden>
          {children}
        </div>
      ) : null}
      {ctx?.open && coords && portalRoot
        ? createPortal(
          <div
            data-select-content
            role="listbox"
            className={cn(
              'select-dropdown fixed max-h-72 overflow-auto rounded-lg border border-brand-border bg-clm-surface p-1.5 shadow-lg',
              className,
              SELECT_MENU_LAYER,
            )}
            style={{
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              minWidth: Math.max(coords.width, 180),
            }}
            onPointerDown={stopOverlayPropagation}
            onMouseDown={stopOverlayPropagation}
            onClick={stopOverlayPropagation}
          >
            {children}
          </div>,
          portalRoot,
        )
        : null}
    </>
  );
}

export function SelectLabel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'px-2.5 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-wider text-brand-ink/45',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SelectItem({
  value,
  children,
  className,
  disabled,
}: {
  value: string;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const ctx = useContext(SelectContext);
  const selected = ctx?.value === value;
  const registerLabel = ctx?.registerLabel;
  // Stringify once per children identity; effect must NOT depend on full ctx
  // (ctx is recreated when parents pass inline onValueChange).
  const labelText = useMemo(() => reactNodeToText(children), [children]);

  useEffect(() => {
    if (labelText && registerLabel) registerLabel(value, labelText);
  }, [registerLabel, value, labelText]);

  const choose = () => {
    if (disabled) return;
    if (labelText) registerLabel?.(value, labelText);
    ctx?.onValueChange?.(value);
    ctx?.setOpen(false);
  };

  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      disabled={disabled}
      className={cn(
        'relative flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-sm transition-colors duration-150',
        'hover:bg-brand-hover/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand/30',
        selected &&
        (ctx?.valueColor
          ? 'bg-brand-hover/80 font-medium hover:bg-brand-hover'
          : 'bg-primary/12 font-medium text-primary hover:bg-primary/15'),
        disabled && 'opacity-45 hover:bg-transparent',
        className,
      )}
      // pointerdown: RAC modal focus-traps often cancel the following click
      onPointerDown={(e) => {
        stopOverlayPropagation(e);
        if (e.button !== 0) return;
        choose();
      }}
      onMouseDown={stopOverlayPropagation}
      onClick={(e) => {
        stopOverlayPropagation(e);
      }}
    >
      <span
        className={cn(
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors',
          selected
            ? ctx?.valueColor
              ? 'text-white dark:text-gray-600'
              : 'border-sky-500 bg-sky-100 dark:bg-sky-500/20 text-sky-500'
            : 'border-gray-400 select-item-indicator',
        )}
        style={
          selected && ctx?.valueColor
            ? {
              borderColor: ctx.valueColor,
              backgroundColor: ctx.valueColor,
            }
            : undefined
        }
      >
        {selected && <CheckIcon className="h-2.5 w-2.5 stroke-[3]" />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

export function SelectSeparator() {
  return <div className="my-1 h-px bg-brand-border" role="separator" />;
}

export const SelectGroup = ({ children }: { children: ReactNode }) => (
  <div className="py-0.5">{children}</div>
);
