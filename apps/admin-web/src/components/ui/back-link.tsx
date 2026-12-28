import { Link } from '@tanstack/react-router';
import { IconChevronLeft } from '@heroui/react';

export type BackLinkProps = {
  to: string;
  label: string;
  className?: string;
};

/**
 * Text-style back navigation: HeroUI chevron + label (not a button chrome).
 */
export function BackLink({ to, label, className }: BackLinkProps) {
  return (
    <Link
      to={to}
      className={['ui-back-link', className].filter(Boolean).join(' ')}
      aria-label={label}
    >
      <IconChevronLeft width={16} height={16} className="ui-back-link-icon" aria-hidden />
      <span>{label}</span>
    </Link>
  );
}
