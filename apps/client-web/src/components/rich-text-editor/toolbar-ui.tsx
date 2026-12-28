import type { MouseEvent, ReactNode } from 'react';
import { cn } from '../../features/form-builder/lib/utils.js';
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
  className,
}: {
  label: string;
  onAction: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      className={cn(
        'inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-0.5 rounded-md px-1.5 sm:h-8 sm:min-w-8',
        TOOLBAR_CONTROL_BASE,
        'disabled:pointer-events-none disabled:opacity-40',
        active && TOOLBAR_CONTROL_ACTIVE,
        className,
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
  return (
    <span
      aria-hidden
      className="mx-0.5 h-5 w-px shrink-0 bg-gray-300 dark:bg-gray-600 sm:mx-1"
    />
  );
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
        'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm sm:py-1.5',
        'text-foreground hover:bg-gray-100 dark:hover:bg-gray-800/80',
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
        'inline-flex h-9 shrink-0 cursor-pointer items-center gap-0.5 rounded-md px-1.5 sm:h-8',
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
