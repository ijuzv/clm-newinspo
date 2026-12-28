import { useNavigate } from '@tanstack/react-router';
import { Table } from '../../../components/ui/index.js';
import type { ListViewMode } from '../../tenant-management/components/list-view-mode.js';
import type { GuideListItem } from '../api.js';
import {
  formatGuideDate,
  GuideCard,
  GuideIconAvatar,
  GuideListRow,
  GuideStatusBadge,
} from './guide-list-items.js';

function GuideListTable({ items }: { items: GuideListItem[] }) {
  const navigate = useNavigate();
  return (
    <Table
      aria-label="Guide collections"
      empty="No guide collections yet."
      onRowClick={(id) => navigate({ to: '/guides/$id', params: { id } })}
      columns={[
        { key: 'title', label: 'Title', isRowHeader: true },
        { key: 'status', label: 'Status' },
        { key: 'articles', label: 'Articles', align: 'end' },
        { key: 'version', label: 'Version', align: 'end' },
        { key: 'media', label: 'Media' },
        { key: 'published', label: 'Published' },
        { key: 'updated', label: 'Updated' },
      ]}
      rows={items.map((item) => ({
        id: item.id,
        cells: {
          title: (
            <div className="flex items-center gap-3">
              <GuideIconAvatar title={item.title} />
              <div className="min-w-0">
                <span className="font-medium">{item.title}</span>
                {item.description ? (
                  <p className="line-clamp-1 text-xs text-[var(--admin-muted)]">
                    {item.description}
                  </p>
                ) : null}
              </div>
            </div>
          ),
          status: <GuideStatusBadge status={item.status} />,
          articles: item.articleCount,
          version: `v${item.version}`,
          media: item.hasMedia ? 'Included' : 'Text only',
          published: formatGuideDate(item.publishedAt),
          updated: formatGuideDate(item.updatedAt),
        },
      }))}
    />
  );
}

export function GuideListCollection({
  items,
  mode,
}: {
  items: GuideListItem[];
  mode: ListViewMode;
}) {
  if (mode === 'table') return <GuideListTable items={items} />;

  if (mode === 'list') {
    return (
      <div className="tenant-list-rows">
        {items.map((item) => (
          <GuideListRow key={item.id} item={item} />
        ))}
      </div>
    );
  }

  return (
    <div className="tenant-card-list">
      {items.map((item) => (
        <GuideCard key={item.id} item={item} />
      ))}
    </div>
  );
}
