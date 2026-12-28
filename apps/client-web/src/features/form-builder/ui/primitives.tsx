import {
  cloneElement,
  forwardRef,
  isValidElement,
  type ComponentProps,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { Label as HeroLabel } from '@heroui/react';
import {
  fieldChromeClass,
} from '../../../lib/field-styles.js';
import { cn } from '../lib/utils.js';

type ButtonVariant =
  | 'default'
  | 'destructive'
  | 'outline'
  | 'secondary'
  | 'ghost'
  | 'link'
  | 'success'
  | 'warning'
  | 'accent'
  | 'info';

const buttonBase =
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-all duration-200 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-brand-hover disabled:text-brand-ink/40 disabled:opacity-100 disabled:shadow-none active:scale-[0.98]';

const buttonVariants: Record<ButtonVariant, string> = {
  default:
    'bg-brand text-[var(--accent-foreground,#ffffff)] shadow-sm hover:bg-[var(--clm-brand-hover)] hover:shadow-md',
  destructive:
    'bg-danger text-white shadow-sm shadow-danger/20 hover:bg-danger/90 hover:shadow-md',
  outline:
    'border border-brand-border bg-clm-surface text-foreground shadow-sm hover:border-brand-border hover:bg-brand-hover hover:shadow disabled:border-brand-border/60 disabled:hover:bg-brand-hover disabled:hover:shadow-none',
  secondary:
    'bg-slate-200 text-brand-ink shadow-sm hover:bg-slate-200 dark:bg-slate-800 dark:text-brand-ink dark:hover:bg-slate-700',
  ghost: 'text-brand-ink/80 hover:bg-brand-hover hover:text-foreground',
  link: 'h-auto p-0 text-brand underline-offset-4 hover:underline active:scale-100 disabled:bg-transparent',
  success:
    'bg-[#16a34a] text-white shadow-sm shadow-[#16a34a]/30 hover:bg-[#15803d] hover:shadow-md',
  warning:
    'bg-warning text-white shadow-sm shadow-warning/20 hover:bg-warning/90 hover:shadow-md',
  accent:
    'bg-brand text-[var(--accent-foreground,#ffffff)] shadow-sm hover:bg-[var(--clm-brand-hover)]',
  info: 'bg-sky-600 text-white shadow-sm hover:bg-sky-700 hover:shadow-md',
};

const buttonSizes: Record<'default' | 'sm' | 'lg' | 'icon', string> = {
  sm: 'h-8 px-3 text-xs',
  default: 'h-10 px-4 text-sm',
  lg: 'h-11 px-6 text-base',
  icon: 'h-9 w-9 min-w-9 p-0',
};

export interface ButtonProps extends Omit<ComponentProps<'button'>, 'size'> {
  variant?: ButtonVariant;
  size?: 'default' | 'sm' | 'lg' | 'icon';
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'default',
      size = 'default',
      asChild,
      type = 'button',
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const classes = cn(
      buttonBase,
      buttonVariants[variant],
      buttonSizes[size],
      variant === 'link' && 'shadow-none',
      className,
    );

    if (asChild && isValidElement(children)) {
      return cloneElement(
        children as ReactElement<{ className?: string; ref?: any }>,
        {
          className: cn(
            classes,
            (children as ReactElement<{ className?: string; ref?: any }>).props
              .className,
          ),
          ref,
        },
      );
    }

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        className={classes}
        {...props}
      >
        {children}
      </button>
    );
  },
);
Button.displayName = 'Button';

export interface InputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size'
> {
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

/** Digits + at most one `.` (no signs / letters / scientific `e`). */
function sanitizeNonNegativeNumber(raw: string): string {
  let out = '';
  let seenDot = false;
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') out += ch;
    else if (ch === '.' && !seenDot) {
      seenDot = true;
      out += ch;
    }
  }
  return out;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { className, type, onKeyDown, onWheel, onChange, min, ...props },
    ref,
  ) => {
    const isNumber = type === 'number';
    const resolvedMin = isNumber && min === undefined ? 0 : min;

    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          'h-10 w-full rounded-lg border border-brand-border bg-clm-surface text-brand-ink px-3.5 py-2 text-sm shadow-sm outline-none transition-all duration-200',
          'placeholder:text-brand-ink/45',
          fieldChromeClass,
          isNumber &&
          'clm-num [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
          className,
        )}
        {...props}
        inputMode={isNumber ? (props.inputMode ?? 'decimal') : props.inputMode}
        min={resolvedMin}
        onKeyDown={(e) => {
          if (isNumber) {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
            }
            // Block signs + scientific notation (`e` / `E`) — type=number still allows these.
            if (
              e.key === '-' ||
              e.key === '+' ||
              e.key === 'e' ||
              e.key === 'E' ||
              e.key === 'Minus' ||
              e.key === 'Add' ||
              e.key === 'Subtract'
            ) {
              e.preventDefault();
            }
          }
          onKeyDown?.(e);
        }}
        onWheel={(e) => {
          if (isNumber) e.currentTarget.blur();
          onWheel?.(e);
        }}
        onChange={(e) => {
          if (isNumber) {
            const cleaned = sanitizeNonNegativeNumber(e.target.value);
            if (cleaned !== e.target.value) e.target.value = cleaned;
          }
          onChange?.(e);
        }}
      />
    );
  },
);
Input.displayName = 'Input';

export const Label = forwardRef<
  HTMLLabelElement,
  LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <HeroLabel ref={ref} className={cn('text-sm', className)} {...props} />
));
Label.displayName = 'Label';

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[60px] w-full rounded-lg border border-brand-border bg-clm-surface text-brand-ink px-3.5 py-2.5 text-sm shadow-sm outline-none transition-all duration-200',
      'placeholder:text-brand-ink/45',
      fieldChromeClass,
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl border border-brand-border bg-clm-surface text-foreground shadow-sm',
        className,
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  variant = 'default',
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  /** `tone` = structure only; pass status colors via className (avoids outline override). */
  variant?: 'default' | 'secondary' | 'outline' | 'tone';
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        variant === 'outline' &&
        'border-brand-border bg-clm-surface text-brand-ink/70',
        variant === 'secondary' &&
        'border-transparent bg-brand-hover text-brand-ink/80',
        variant === 'default' &&
        'border-transparent bg-primary/15 text-primary',
        // tone: no fill/text defaults — status maps own border/bg/text
        className,
      )}
      {...props}
    />
  );
}

export function Separator({
  className,
  ...props
}: HTMLAttributes<HTMLHRElement>) {
  return (
    <hr
      className={cn(
        'm-0 block h-0 w-full shrink-0 border-x-0 border-b-0 border-t border-solid border-brand-border',
        className,
      )}
      {...props}
    />
  );
}

export function ScrollArea({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('overflow-auto', className)}>{children}</div>;
}
