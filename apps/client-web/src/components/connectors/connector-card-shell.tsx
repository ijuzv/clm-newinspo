import type { ReactNode } from 'react';
import { cn } from '../../features/form-builder/lib/utils.js';
import { connectorStyles } from './lib/connector-styles.js';

type Props = {
  children: ReactNode;
  className?: string;
};

export function ConnectorCardShell({ children, className }: Props) {
  return (
    <article className={cn(connectorStyles.card, className)}>{children}</article>
  );
}

export function ConnectorIconWell({ children }: { children: ReactNode }) {
  return <div className={connectorStyles.iconWell}>{children}</div>;
}

/** Scroll-safe content region — keeps actions pinned below details. */
export function ConnectorCardBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
      {children}
    </div>
  );
}

export function ConnectorCardActions({ children }: { children: ReactNode }) {
  return (
    <div className="border-brand-border mt-2.5 flex shrink-0 flex-wrap items-center justify-end gap-2 border-t pt-2">
      {children}
    </div>
  );
}
