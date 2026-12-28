import type { ReactNode } from 'react';
import { Card } from '@heroui/react';
import { cn } from '../features/form-builder/lib/utils.js';

type EmptyStateProps = {
  message: string;
  tone?: 'default' | 'danger';
  action?: ReactNode;
};

/** Shared list/page empty frame — dotted card, stable height. */
export function EmptyState({
  message,
  tone = 'default',
  action,
}: EmptyStateProps) {
  return (
    <Card className="border border-dotted border-brand-border bg-clm-surface shadow-none">
      <Card.Content className="flex min-h-48 flex-col items-center justify-center gap-3 py-12 text-center">
        <p
          className={cn(
            'text-sm',
            tone === 'danger' ? 'text-danger' : 'text-brand-muted',
          )}
        >
          {message}
        </p>
        {action ? <div>{action}</div> : null}
      </Card.Content>
    </Card>
  );
}
