import type { ReactElement } from 'react';

/** Shared shell for status-rail list cards. Height follows content (no fixed tablet height). */
export const listEntityCardShell =
  'flex w-full min-w-0 flex-col overflow-hidden border border-brand-border border-l-4 shadow-sm h-auto';

/** 4 primary fields: 2 on phone, 4 on tablet+ (avoids orphan row). */
export const listEntityPrimaryGrid4 =
  'grid shrink-0 grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-4 md:gap-x-4';

export const listEntityExtraGrid4 =
  'grid grid-cols-2 gap-x-3 gap-y-1.5 md:grid-cols-4 md:gap-x-4';

/** 5 primary fields: 2 → 3 on tablet → 5 on desktop. */
export const listEntityPrimaryGrid5 =
  'grid shrink-0 grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-3 md:gap-x-4 lg:grid-cols-5';

export const listEntityExtraGrid5 =
  'grid grid-cols-2 gap-x-3 gap-y-1.5 md:grid-cols-3 md:gap-x-4 lg:grid-cols-5';

/** 6 primary fields: 2 → 3 on tablet → 6 on desktop. */
export const listEntityPrimaryGrid6 =
  'grid shrink-0 grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-3 md:gap-x-4 lg:grid-cols-6';

export function ListEntityFieldCell({
  label,
  value,
}: {
  label: string;
  value: string;
}): ReactElement {
  return (
    <div className="min-w-0 leading-tight">
      <p className="text-[11px] font-medium text-brand-muted">{label}</p>
      <p className="truncate text-sm font-medium text-foreground" title={value}>
        {value}
      </p>
    </div>
  );
}
