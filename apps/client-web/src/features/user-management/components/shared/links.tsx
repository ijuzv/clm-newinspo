import { Link } from '@tanstack/react-router';
import { umBackLinkClass } from './um-styles.js';

const linkClass =
  'bg-accent text-accent-foreground inline-flex cursor-pointer items-center justify-center rounded-lg px-3.5 py-1.5 text-sm font-medium transition-opacity hover:opacity-90';

const linkGhostClass =
  'text-foreground hover:bg-brand-hover inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors';

type LinkProps = {
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
  children: React.ReactNode;
  className?: string;
};

export function PrimaryLink({ to, params, search, children }: LinkProps) {
  return (
    <Link to={to} params={params} search={search} className={linkClass}>
      {children}
    </Link>
  );
}

/** Stronger back/navigation CTA (gap for icon + label, no underline). */
export function GhostLink({
  to,
  params,
  search,
  children,
  className,
}: LinkProps) {
  return (
    <Link
      to={to}
      params={params}
      search={search}
      className={className ?? umBackLinkClass}
    >
      {children}
    </Link>
  );
}

export { linkGhostClass };
