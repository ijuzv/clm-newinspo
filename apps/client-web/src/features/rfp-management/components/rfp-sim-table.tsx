import type { ReactNode, WheelEvent } from 'react';
import React from 'react';
import { cn } from '../../form-builder/lib/utils.js';
import { chainWheelYToParent } from './scroll-chain-y.js';

const STICKY_END =
  'sticky right-0 shadow-[-6px_0_8px_-6px_rgba(15,23,42,0.18)]';

export function SimTable({
  headers,
  children,
  compact = false,
  stickyLast = false,
}: {
  headers: string[];
  children: ReactNode;
  compact?: boolean;
  /** Pin the last column (actions) while the rest of the table scrolls. */
  stickyLast?: boolean;
}) {
  const cellPad = compact ? 'px-2 py-1.5' : 'px-3 py-2.5';
  const last = headers.length - 1;

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    if (chainWheelYToParent(event.currentTarget, event.deltaY)) {
      event.preventDefault();
    }
  }

  return (
    <div
      onWheel={onWheel}
      className={cn(
        'clm-scroll-table max-h-full overscroll-x-contain rounded-xl border border-brand-border',
        stickyLast ? '[scrollbar-width:thin]' : 'scrollbar-none',
      )}
    >
      <table className="w-max min-w-full text-start text-sm">
        <thead className="border-b border-brand-border text-xs uppercase text-brand-ink/55">
          <tr>
            {headers.map((header, index) => (
              <th
                key={`${header}-${index}`}
                className={cn(
                  cellPad,
                  'whitespace-nowrap font-semibold text-start',
                  stickyLast &&
                    index === last &&
                    `${STICKY_END} z-20 bg-brand-hover`,
                )}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function SimTableRow({ children }: { children: ReactNode }) {
  return (
    <tr className="group border-b border-brand-border/60 last:border-0 hover:bg-brand-hover/50">
      {children}
    </tr>
  );
}

export function SimTd({
  children,
  className,
  compact = false,
  stickyEnd = false,
}: {
  children: ReactNode;
  className?: string;
  compact?: boolean;
  stickyEnd?: boolean;
}) {
  const pad = compact ? 'px-2 py-1.5' : 'px-3 py-2.5';
  return (
    <td
      className={cn(
        pad,
        'align-middle',
        stickyEnd
          ? `${STICKY_END} isolate z-10 whitespace-nowrap bg-clm-surface group-hover:bg-brand-hover`
          : 'whitespace-nowrap',
        className,
      )}
    >
      {children}
    </td>
  );
}
