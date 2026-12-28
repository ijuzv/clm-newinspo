import type { CSSProperties, ReactNode } from 'react';
import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../features/form-builder/lib/utils.js';
import { Badge } from '../../features/form-builder/ui/badge.js';
import { Checkbox } from '../../features/form-builder/ui/checkbox.js';
import {
  ChevronRightIcon,
  QuestionMarkCircleIcon,
} from '@heroicons/react/24/outline';
import {
  computeHelpTipCoords,
  HELP_TIP_PANEL_CLASS,
  type HelpTipCoords,
} from '../../lib/help-tip-position.js';

/** Shared workflow stepper typography & sizing tokens */
export const wf = {
  title: 'wf-title',
  muted: 'wf-muted',
  label: 'wf-label',
  caption: 'wf-caption',
  icon: 'wf-icon',
  chevron: 'wf-chevron',
  control: 'wf-control',
  input: 'wf-input',
  ribbon: 'wf-ribbon',
  stepBadge: 'wf-step-badge',
  chip: 'wf-chip',
} as const;

function useFinePointerHover(): boolean {
  const [fine, setFine] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(hover: hover) and (pointer: fine)').matches
      : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setFine(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return fine;
}

/**
 * Desktop / laptop: native `title` hover (unchanged).
 * Mobile / tablet: tap opens a themed, responsive portaled tip.
 */
export function HelpTip({ text, label }: { text: string; label?: string }) {
  const tipId = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const fineHover = useFinePointerHover();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<HelpTipCoords | null>(null);

  const updateCoords = () => {
    const el = rootRef.current;
    if (!el) return;
    setCoords(computeHelpTipCoords(el.getBoundingClientRect()));
  };

  useLayoutEffect(() => {
    if (!open || fineHover) {
      setCoords(null);
      return;
    }
    updateCoords();
  }, [open, fineHover]);

  useEffect(() => {
    if (!open || fineHover) return;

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
  }, [open, fineHover, tipId]);

  if (!text) return null;

  const tipStyle: CSSProperties | undefined = coords
    ? {
        top: coords.top,
        left: coords.left,
        width: coords.width,
        maxHeight: coords.maxHeight,
      }
    : undefined;

  return (
    <span ref={rootRef} className="inline-flex shrink-0">
      <button
        type="button"
        className={cn(
          'inline-flex text-brand-ink/45 transition-colors hover:text-primary',
          'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-full',
          open && !fineHover && 'text-primary',
        )}
        title={fineHover ? text : undefined}
        aria-label={label ?? text}
        aria-expanded={!fineHover ? open : undefined}
        aria-describedby={!fineHover && open ? tipId : undefined}
        onClick={() => {
          if (fineHover) return;
          setOpen((v) => !v);
        }}
      >
        <QuestionMarkCircleIcon className="h-3.5 w-3.5" aria-hidden />
      </button>

      {!fineHover && open && coords && typeof document !== 'undefined'
        ? createPortal(
            <span
              id={tipId}
              role="tooltip"
              style={tipStyle}
              className={cn('fixed z-[1300] overflow-y-auto', HELP_TIP_PANEL_CLASS)}
            >
              {text}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}

export function WorkflowPathBreadcrumb({ path }: { path: string }) {
  const segments = path.split(' → ');
  return (
    <div
      className="w-full overflow-x-auto pb-1 scrollbar-none"
      role="region"
      aria-label="Configured workflow path"
      tabIndex={0}
    >
      <ol className="flex min-w-max items-center">
        {segments.map((segment, i) => {
          const endpoint = i === 0 || i === segments.length - 1;
          return (
            <li key={`${segment}-${i}`} className="flex items-center">
              {i > 0 && (
                <span className="wf-config-path-connector" aria-hidden>
                  <ChevronRightIcon />
                </span>
              )}
              <span
                className={cn(
                  'wf-config-path-node',
                  endpoint && 'wf-config-path-node--endpoint',
                )}
              >
                <span className="wf-config-path-dot" aria-hidden />
                {segment}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function StepSequenceBadge({ index }: { index: number }) {
  return (
    <span className={cn(wf.stepBadge, 'bg-primary/15 text-primary')}>
      {index + 1}
    </span>
  );
}

export function WorkflowSectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <h2 className={cn(wf.title, 'font-semibold')}>{title}</h2>
        {description ? <HelpTip text={description} /> : null}
      </div>
      {action}
    </div>
  );
}

export function WorkflowStatusBadge({ status }: { status: string }) {
  const key = status.trim().toLowerCase();
  const tone =
    key === 'published'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
      : key === 'draft'
        ? 'border-brand-border bg-brand-hover text-brand-ink/70'
        : key === 'inactive'
          ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
          : 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/45 dark:text-indigo-200';
  return (
    <Badge variant="tone" className={`capitalize ${tone}`}>
      {status}
    </Badge>
  );
}

export function WorkflowEmptyHint({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-amber-300/60 bg-amber-50/80 px-4 py-3 dark:border-amber-800/50 dark:bg-amber-950/20">
      <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
        {title}
      </p>
      <p className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-200/80">
        {description}
      </p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function WorkflowFieldLabel({
  children,
  hint,
}: {
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="mb-0.5 flex items-center gap-1">
      <label className={wf.label}>{children}</label>
      {hint ? <HelpTip text={hint} /> : null}
    </div>
  );
}

export function SelectOptionText({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate leading-tight">{title}</span>
      {description ? (
        <span className="truncate text-[11px] font-normal leading-snug text-brand-muted">
          {description}
        </span>
      ) : null}
    </span>
  );
}

/** Compact choice pills — selected state uses accent + embossed press. */
export function ChoiceCards<T extends string>({
  value,
  onChange,
  options,
  columns = 2,
  compact = true,
  accent = 'primary',
}: {
  value: T;
  onChange: (value: T) => void;
  options: {
    value: T;
    label: string;
    description?: string;
    disabled?: boolean;
  }[];
  columns?: 2 | 3;
  compact?: boolean;
  accent?: 'primary' | 'success' | 'warning' | 'info' | 'danger';
}) {
  const selectedTone =
    accent === 'success'
      ? 'border-emerald-500/70 bg-emerald-50 text-emerald-900 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.75),0_1px_2px_0_rgba(16,185,129,0.25)] ring-1 ring-emerald-500/25 dark:border-emerald-400/50 dark:bg-emerald-950/45 dark:text-emerald-100'
      : accent === 'warning'
        ? 'border-amber-500/70 bg-amber-50 text-amber-950 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.75),0_1px_2px_0_rgba(245,158,11,0.25)] ring-1 ring-amber-500/25 dark:border-amber-400/50 dark:bg-amber-950/40 dark:text-amber-100'
        : accent === 'info'
          ? 'border-slate-500/50 bg-slate-100 text-slate-900 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.8),0_1px_2px_0_rgba(15,23,42,0.12)] ring-1 ring-slate-400/30 dark:border-slate-400/40 dark:bg-slate-800/60 dark:text-slate-100'
          : accent === 'danger'
            ? 'border-rose-500/70 bg-rose-50 text-rose-900 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.75),0_1px_2px_0_rgba(244,63,94,0.2)] ring-1 ring-rose-500/25 dark:border-rose-400/50 dark:bg-rose-950/40 dark:text-rose-100'
            : 'border-primary/60 bg-primary/10 text-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.7),0_1px_2px_0_rgba(0,0,0,0.08)] ring-1 ring-primary/20';

  return (
    <div
      className={cn(
        'grid gap-1.5',
        columns === 3 ? 'grid-cols-3' : 'grid-cols-2',
      )}
      role="radiogroup"
    >
      {options.map((opt) => {
        const selected = value === opt.value;
        const disabled = !!opt.disabled;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-disabled={disabled}
            disabled={disabled}
            title={opt.description}
            className={cn(
              'rounded-md border text-left transition-all duration-150',
              compact ? 'px-2 py-1.5' : 'px-3 py-2.5',
              disabled
                ? 'cursor-not-allowed border-brand-border bg-brand-hover text-brand-ink/45 opacity-60'
                : selected
                  ? selectedTone
                  : 'border-brand-border bg-clm-surface text-foreground hover:border-brand-border hover:bg-brand-hover',
            )}
            onClick={() => {
              if (!disabled) onChange(opt.value);
            }}
          >
            <span
              className={cn(
                'block font-medium leading-tight',
                compact ? 'text-xs' : 'text-sm',
              )}
            >
              {opt.label}
            </span>
            {!compact && opt.description ? (
              <span className="mt-0.5 block text-[11px] leading-snug opacity-70">
                {opt.description}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Embossed 2-option switch (e.g. Resume / Restart). */
export function EmbossedToggle<T extends string>({
  value,
  onChange,
  options,
  disabled = false,
  'aria-label': ariaLabel,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; description?: string }[];
  disabled?: boolean;
  'aria-label'?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex rounded-lg border border-brand-border/90 bg-brand-hover/80 p-0.5 shadow-inner dark:bg-brand-hover/10',
        disabled && 'pointer-events-none opacity-60',
      )}
      role="group"
      aria-label={ariaLabel}
      aria-disabled={disabled}
    >
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.description}
            aria-pressed={selected}
            disabled={disabled}
            className={cn(
              'min-w-[4.5rem] rounded-md px-3 py-1.5 text-xs font-semibold tracking-wide transition-all duration-150',
              selected
                ? 'bg-clm-surface text-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.85),0_1px_2px_0_rgba(15,23,42,0.14),0_0_0_1px_rgba(15,23,42,0.06)] ring-1 ring-brand-border/80 dark:bg-brand-hover dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_1px_3px_0_rgba(0,0,0,0.45)]'
                : 'text-brand-muted hover:text-foreground',
              disabled && 'cursor-not-allowed',
            )}
            onClick={() => {
              if (!disabled) onChange(opt.value);
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function StepConfigBlock({
  icon,
  title,
  description,
  accent = 'default',
  headerRight,
  children,
  locked = false,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  accent?: 'default' | 'success' | 'danger' | 'warning' | 'info';
  headerRight?: ReactNode;
  children?: ReactNode;
  locked?: boolean;
}) {
  const accentBar =
    accent === 'success'
      ? 'border-s-success'
      : accent === 'danger'
        ? 'border-s-danger'
        : accent === 'warning'
          ? 'border-s-warning'
          : accent === 'info'
            ? 'border-s-primary'
            : 'border-s-brand-border';

  return (
    <div
      className={cn(
        'space-y-2 rounded-md border border-brand-border border-s-[3px] bg-clm-surface p-2',
        accentBar,
        locked && 'pointer-events-none opacity-60',
      )}
      aria-disabled={locked || undefined}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {icon ? (
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-hover text-brand-ink/70">
              {icon}
            </span>
          ) : null}
          <p className={cn(wf.title, 'font-semibold')}>{title}</p>
          {description ? <HelpTip text={description} /> : null}
        </div>
        {headerRight}
      </div>
      {children}
    </div>
  );
}

export function ToggleSetting({
  checked,
  onCheckedChange,
  title,
  description,
  accent = 'primary',
  disabled = false,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  title: string;
  description?: string;
  accent?: 'primary' | 'success' | 'danger' | 'warning' | 'info' | 'violet';
  disabled?: boolean;
}) {
  const onStyle =
    accent === 'success'
      ? 'border-success/45 bg-success/10 text-success-700 dark:text-success-400'
      : accent === 'danger'
        ? 'border-danger/45 bg-danger/10 text-danger-700 dark:text-danger-400'
        : accent === 'warning'
          ? 'border-warning/50 bg-warning/10 text-warning-800 dark:text-warning-400'
          : accent === 'info'
            ? 'border-slate-400/50 bg-slate-100 text-slate-800 dark:border-slate-500/40 dark:bg-slate-800/50 dark:text-slate-100'
            : accent === 'violet'
              ? 'border-indigo-400/45 bg-indigo-50 text-indigo-900 dark:border-indigo-500/40 dark:bg-indigo-950/40 dark:text-indigo-100'
              : 'border-primary/40 bg-primary/10 text-primary';

  const checkAccent =
    accent === 'success'
      ? 'accent-[var(--heroui-success)]'
      : accent === 'danger'
        ? 'accent-[var(--heroui-danger)]'
        : accent === 'warning'
          ? 'accent-[var(--heroui-warning)]'
          : accent === 'info'
            ? 'accent-slate-700'
            : accent === 'violet'
              ? 'accent-indigo-600'
              : 'accent-[var(--heroui-primary)]';

  return (
    <label
      className={cn(
        'flex items-center gap-2 rounded-md border px-2 py-1.5 transition-colors duration-150',
        disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer',
        checked
          ? onStyle
          : 'border-brand-border bg-clm-surface text-foreground hover:bg-brand-hover',
      )}
    >
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={disabled ? undefined : onCheckedChange}
        className={checkAccent}
      />
      <span className="min-w-0 flex-1 select-none text-xs font-medium leading-tight">
        {title}
      </span>
      {description ? <HelpTip text={description} /> : null}
    </label>
  );
}
