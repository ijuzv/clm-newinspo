import type { ReactNode } from 'react';
import { cn } from '../features/form-builder/lib/utils.js';

/** Muted label + stronger value for list-card meta lines. */
export function MetaField({
  label,
  value,
  className,
}: {
  label: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn(className)}>
      <span className="text-brand-ink/45">{label}</span>{' '}
      <span className="text-brand-ink/70">{value}</span>
    </span>
  );
}
