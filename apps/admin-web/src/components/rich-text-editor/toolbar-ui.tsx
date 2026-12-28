import type { MouseEvent, ReactNode } from 'react';
import { cn } from './cn.js';
import {
  TOOLBAR_CONTROL_ACTIVE,
  TOOLBAR_CONTROL_BASE,
  TOOLBAR_MENU_ROW_ACTIVE,
} from './editor-content-classes.js';

function preventFocusLoss(e: MouseEvent) {
  e.preventDefault();
}

export function ToolbarButton({
  label,
  onAction,
  active = false,
  disabled,
  children,
}: {
  label: string;
  onAction: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      className={cn(
        'inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-0.5 rounded-md px-1.5',
        TOOLBAR_CONTROL_BASE,
        'disabled:pointer-events-none disabled:opacity-40',
        active && TOOLBAR_CONTROL_ACTIVE,
      )}
      onMouseDown={(e) => {
        preventFocusLoss(e);
        if (!disabled) onAction();
      }}
    >
      {children}
    </button>
  );
}

export function ToolbarDivider() {
  return <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-black/15" />;
}

export function ToolbarGroup({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center gap-0.5">{children}</div>;
}

export function MenuRow({
  label,
  active,
  onSelect,
  leading,
}: {
  label: string;
  active?: boolean;
  onSelect: () => void;
  leading?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-black hover:bg-black/5',
        active && TOOLBAR_MENU_ROW_ACTIVE,
      )}
      onMouseDown={(e) => {
        preventFocusLoss(e);
        onSelect();
      }}
    >
      {leading}
      {label}
    </button>
  );
}

/** Popover trigger chip — span avoids invalid nested buttons inside PopoverTrigger. */
export function MenuTrigger({
  label,
  active,
  disabled,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      role="button"
      tabIndex={disabled ? -1 : 0}
      title={label}
      aria-label={label}
      aria-disabled={disabled || undefined}
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 shrink-0 cursor-pointer items-center gap-0.5 rounded-md px-1.5',
        TOOLBAR_CONTROL_BASE,
        disabled && 'pointer-events-none opacity-40',
        active && TOOLBAR_CONTROL_ACTIVE,
      )}
      onMouseDown={preventFocusLoss}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
      }}
    >
      {children}
    </span>
  );
}
