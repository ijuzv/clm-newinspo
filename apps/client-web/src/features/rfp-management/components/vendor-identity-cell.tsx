import { cn } from '../../form-builder/lib/utils.js';

/** First two letters: two words → first of each; else first two chars. */
export function vendorInitials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  }
  const one = (name ?? '').trim();
  return one.slice(0, 2).toUpperCase() || '?';
}

export function VendorIdentityCell({
  name,
  email,
  logoUrl,
  compact,
  hideEmailOnMobile = false,
  centered = false,
}: {
  name: string | null | undefined;
  email?: string | null;
  logoUrl?: string | null;
  compact?: boolean;
  hideEmailOnMobile?: boolean;
  centered?: boolean;
}) {
  const displayName = name?.trim() || '—';
  const mail = email?.trim() || '';
  const logo = logoUrl?.trim() || '';
  const size = compact ? 'h-7 w-7 text-[10px]' : 'h-8 w-8 text-xs';

  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-2',
        centered && 'inline-flex max-w-full justify-center',
      )}
    >
      {logo ? (
        <img
          src={logo}
          alt=""
          className={cn(
            'shrink-0 rounded-full border border-brand-border bg-clm-surface object-cover',
            size,
          )}
        />
      ) : (
        <span
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-full border border-slate-600 bg-slate-500 font-semibold uppercase text-white',
            size,
          )}
          aria-hidden
        >
          {vendorInitials(name)}
        </span>
      )}
      <div className={cn('min-w-0 overflow-hidden', centered ? 'max-w-full' : 'flex-1')}>
        <span className="block truncate font-medium" title={displayName}>
          {displayName}
        </span>
        {mail ? (
          <span
            className={cn(
              'block truncate text-[11px] text-brand-muted',
              hideEmailOnMobile && 'hidden sm:block',
            )}
            title={mail}
          >
            {mail}
          </span>
        ) : null}
      </div>
    </div>
  );
}
