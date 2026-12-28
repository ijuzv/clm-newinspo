import type { ComponentType, ReactNode, SVGProps } from 'react';
import { Link } from '@tanstack/react-router';

export type MetricTone = 'default' | 'success' | 'warning' | 'danger';

export type MetricTo =
  | '/tenants'
  | '/organizations/registrations'
  | '/organizations/activation'
  | '/organizations/provisioning'
  | '/user-management';

export function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  to,
  search,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  to?: MetricTo;
  search?: { status?: string };
  tone?: MetricTone;
}) {
  const inner = (
    <>
      {Icon ? (
        <span className={`admin-metric-icon is-${tone}`} aria-hidden>
          <Icon />
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="admin-metric-label">{label}</p>
        <p className="admin-metric-value">
          {typeof value === 'number' ? value.toLocaleString() : value}
        </p>
        {hint ? <p className="admin-metric-hint">{hint}</p> : null}
      </div>
    </>
  );

  if (to === '/user-management') {
    return (
      <Link
        to="/user-management"
        search={{ tab: 'users', status: search?.status }}
        className={`admin-metric is-${tone} is-link`}
      >
        {inner}
      </Link>
    );
  }

  if (to === '/tenants') {
    return (
      <Link
        to="/tenants"
        search={{ status: search?.status }}
        className={`admin-metric is-${tone} is-link`}
      >
        {inner}
      </Link>
    );
  }

  if (to === '/organizations/provisioning') {
    return (
      <Link
        to="/organizations/provisioning"
        search={{ status: search?.status }}
        className={`admin-metric is-${tone} is-link`}
      >
        {inner}
      </Link>
    );
  }

  if (to) {
    return (
      <Link to={to} className={`admin-metric is-${tone} is-link`}>
        {inner}
      </Link>
    );
  }

  return <div className={`admin-metric is-${tone}`}>{inner}</div>;
}

export function MetricGrid({ children }: { children: ReactNode }) {
  return <div className="admin-metric-grid">{children}</div>;
}
