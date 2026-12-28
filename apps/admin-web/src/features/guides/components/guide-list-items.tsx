import { Link } from '@tanstack/react-router';
import { guideIcon } from '@clm/guide-content';
import { StatusBadge } from '../../tenant-management/components/ui.js';
import type { GuideListItem } from '../api.js';

export function formatGuideDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString() : '—';
}

export function guideStats(item: GuideListItem) {
  return [
    { label: 'Articles', value: String(item.articleCount) },
    { label: 'Version', value: `v${item.version}` },
    { label: 'Media', value: item.hasMedia ? 'Included' : 'Text only' },
    { label: 'Published', value: formatGuideDate(item.publishedAt) },
    { label: 'Updated', value: formatGuideDate(item.updatedAt) },
  ];
}

export function GuideStatusBadge({ status }: { status: string }) {
  return status === 'published' ? (
    <StatusBadge status="active" label="Published" />
  ) : (
    <StatusBadge status="inactive" label="Draft" />
  );
}

export function GuideIconAvatar({ title }: { title: string }) {
  const Icon = guideIcon(title);
  return (
    <span className="tenant-card-avatar" aria-hidden>
      <Icon className="size-5" />
    </span>
  );
}

export function GuideCard({ item }: { item: GuideListItem }) {
  return (
    <Link to="/guides/$id" params={{ id: item.id }} className="tenant-card">
      <div className="tenant-card-top">
        <div className="tenant-card-identity">
          <GuideIconAvatar title={item.title} />
          <div className="min-w-0">
            <div className="tenant-card-heading">
              <span className="tenant-card-title">{item.title}</span>
              <div className="tenant-card-badges">
                <GuideStatusBadge status={item.status} />
              </div>
            </div>
            <p className="tenant-card-domain">
              <span className="admin-mono">{item.slug}</span>
            </p>
          </div>
        </div>
      </div>
      <p className="line-clamp-2 text-sm text-[var(--admin-muted)]">
        {item.description || 'No description'}
      </p>
      <div className="tenant-card-stats">
        {guideStats(item).map((stat) => (
          <div key={stat.label} className="tenant-card-stat">
            <span className="tenant-card-stat-label">{stat.label}</span>
            <span className="tenant-card-stat-value">{stat.value}</span>
          </div>
        ))}
      </div>
    </Link>
  );
}

export function GuideListRow({ item }: { item: GuideListItem }) {
  return (
    <Link to="/guides/$id" params={{ id: item.id }} className="tenant-list-row">
      <GuideIconAvatar title={item.title} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="tenant-list-row-title">{item.title}</p>
          <GuideStatusBadge status={item.status} />
        </div>
        <p className="tenant-list-row-sub">{item.description || 'No description'}</p>
        <div className="tenant-list-row-meta">
          {guideStats(item).map((stat) => (
            <span key={stat.label}>
              {stat.label}: {stat.value}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}
