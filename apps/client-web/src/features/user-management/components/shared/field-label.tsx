import type { ReactNode } from 'react';

/** Label with optional required asterisk (always red when shown). */
export function RequiredLabel({
  children,
  required = true,
  className = '',
}: {
  children: ReactNode;
  required?: boolean;
  className?: string;
}) {
  return (
    <span className={`text-sm font-medium ${className}`.trim()}>
      {children}
      {required ? (
        <span className="ms-0.5 text-red-600" aria-hidden>
          *
        </span>
      ) : null}
    </span>
  );
}

export type FieldErrors = Record<string, string>;

/**
 * Pick the first validation message for a toast.
 */
export function firstErrorMessage(errors: FieldErrors): string | undefined {
  const key = Object.keys(errors)[0];
  return key ? errors[key] : undefined;
}
