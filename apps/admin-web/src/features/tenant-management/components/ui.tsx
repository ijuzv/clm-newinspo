import type { ComponentType, ReactNode, SVGProps } from 'react';
import { BackLink as UiBackLink } from '../../../components/ui/back-link.js';
import {
  formatStatusLabel,
  normalizeStatus,
} from '../../../lib/format-status.js';

export function Page({
  children,
  narrow,
  stack = true,
  className,
}: {
  children: ReactNode;
  narrow?: boolean;
  stack?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`admin-page${narrow ? ' admin-page-narrow' : ''}${stack ? ' admin-page-stack' : ''}${className ? ` ${className}` : ''}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  back,
  eyebrow,
  title,
  description,
  actions,
  icon: Icon,
}: {
  back?: ReactNode;
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
}) {
  return (
    <header className="admin-page-header">
      {back ? <div className="admin-page-header-back">{back}</div> : null}
      <div className="admin-page-header-row">
        <div className="admin-page-header-main">
          {eyebrow ? <p className="admin-eyebrow">{eyebrow}</p> : null}
          <div className="admin-page-header-title-row">
            {Icon ? (
              <span className="admin-page-header-icon" aria-hidden>
                <Icon />
              </span>
            ) : null}
            <h1 className="admin-title">{title}</h1>
          </div>
          {description ? <p className="admin-subtitle">{description}</p> : null}
        </div>
        {actions ? (
          <div className="admin-page-header-actions">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return <UiBackLink to={to} label={label} />;
}

export function Panel({
  title,
  description,
  children,
  flush,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  flush?: boolean;
}) {
  return (
    <section className="admin-panel">
      {title ? (
        <div className="admin-panel-header">
          <div>
            <h2 className="admin-panel-title">{title}</h2>
            {description ? (
              <p className="admin-panel-desc">{description}</p>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className={flush ? 'admin-panel-body-flush' : 'admin-panel-body'}>
        {children}
      </div>
    </section>
  );
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const normalizedStatus = normalizeStatus(status);
  const tone =
    normalizedStatus === 'active' ||
    normalizedStatus === 'approved' ||
    normalizedStatus === 'provisioned' ||
    normalizedStatus === 'completed'
      ? 'admin-badge-active'
      : normalizedStatus === 'rejected' ||
          normalizedStatus === 'suspended' ||
          normalizedStatus === 'blocked'
        ? 'admin-badge-suspended'
        : normalizedStatus === 'invite' ||
            normalizedStatus === 'invited' ||
            normalizedStatus === 'pending_review' ||
            normalizedStatus === 'pending' ||
            normalizedStatus === 'inprogress' ||
            normalizedStatus === 'in_progress'
          ? 'admin-badge-invited'
          : 'admin-badge-inactive';
  const displayLabel =
    formatStatusLabel(label) || formatStatusLabel(normalizedStatus);

  return <span className={`admin-badge ${tone}`}>{displayLabel}</span>;
}

export function PlanBadge({ plan }: { plan: string }) {
  return <span className="admin-badge admin-badge-plan">{plan}</span>;
}

export function SegmentTabs({
  items,
  active,
  onChange,
}: {
  items: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="admin-tabs" role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          className={`admin-tab${active === item.id ? ' is-active' : ''}`}
          aria-selected={active === item.id}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="admin-empty">
      <p className="admin-empty-title">{title}</p>
      {description ? <p className="admin-empty-desc">{description}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function EmptyPanel({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="admin-panel">
      <EmptyState
        title={title}
        description={description ?? ''}
        action={action}
      />
    </div>
  );
}

export function StatTile({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="tenant-stat">
      <p className="tenant-stat-label">{label}</p>
      <p className={`tenant-stat-value${mono ? ' admin-mono' : ''}`}>{value}</p>
    </div>
  );
}
