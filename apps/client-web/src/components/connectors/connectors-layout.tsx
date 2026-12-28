import type { ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import type { ConnectorCategoryMeta } from '../../features/connectors/api/types.js';
import { EmptyState } from '../empty-state.js';
import { connectorStyles } from './lib/connector-styles.js';
import { SegmentTabs } from '../segment-tabs.js';

export function ConnectorsSection({
  title,
  subtitle,
  count,
  children,
}: {
  title: string;
  subtitle?: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className={connectorStyles.section}>
      <div>
        <div className="flex items-center gap-2">
          <h2 className={connectorStyles.sectionTitle}>{title}</h2>
          {count !== undefined ? (
            <span className="bg-brand-hover text-brand-ink/70 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums dark:bg-brand-hover/10">
              {count}
            </span>
          ) : null}
        </div>
        {subtitle ? (
          <p className={cn(connectorStyles.sectionSubtitle, 'mt-1')}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function ConnectorsCardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {children}
    </div>
  );
}

export function ConnectorsEmptyState({
  message,
  action,
}: {
  message: string;
  action?: ReactNode;
}) {
  return <EmptyState message={message} action={action} />;
}

/** Category filters — segmented control matching page tabs. */
export function CategoryFilterChips({
  categories,
  value,
  onChange,
}: {
  categories: ConnectorCategoryMeta[];
  value: string;
  onChange: (category: string) => void;
}) {
  const { t } = useTranslation();
  const items = [
    { id: 'all', label: t('connectors:allCategories') },
    ...categories.map((c) => ({ id: c.code, label: c.label })),
  ];

  return (
    <SegmentTabs
      items={items}
      value={value || 'all'}
      onChange={(id) => onChange(id === 'all' ? '' : id)}
      aria-label={t('connectors:categoryFilter')}
    />
  );
}
