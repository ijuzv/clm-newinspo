import { useTranslation } from '@clm/language';
import { CardGrid } from '../../user-management/components/shared/entity-ui.js';
import { ListViewResults } from '../../user-management/components/shared/entity-collection.js';
import type { ListViewMode } from '../../user-management/components/shared/list-view-mode.js';
import { RowTable, type RowTableColumn } from '../../user-management/components/shared/row-table.js';
import { GuideCard, GuideChip, GuideIconTile, GuideListRow } from './guide-card.js';
import { mediaDetail, type GuideItemModel } from './guide-details.js';

/** Cards, list rows and table for collections and articles, all from the same item model. */
export function GuideViews<T extends GuideItemModel>({
  mode,
  items,
  countHeader,
  onOpen,
}: {
  mode: ListViewMode;
  items: T[];
  countHeader: string;
  onOpen: (item: T) => void;
}) {
  const { t } = useTranslation();
  const columns: RowTableColumn<T>[] = [
    {
      id: 'title',
      header: t('guides:columnTitle'),
      width: 'minmax(12rem, 1.3fr)',
      render: (row) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <GuideIconTile title={row.title} size="sm" />
          <span className="truncate font-medium text-brand-ink">{row.title}</span>
        </span>
      ),
    },
    {
      id: 'description',
      header: t('guides:columnDescription'),
      width: 'minmax(10rem, 2fr)',
      render: (row) => (
        <span className="block truncate text-brand-ink/70">{row.description || '—'}</span>
      ),
    },
    {
      id: 'count',
      header: countHeader,
      width: '8rem',
      render: (row) => <span className="text-brand-ink/80">{row.count.value}</span>,
    },
    {
      id: 'version',
      header: t('guides:detail.version'),
      width: '5.5rem',
      render: (row) => <span className="font-medium text-brand-ink/70">v{row.version}</span>,
    },
    {
      id: 'media',
      header: t('guides:detail.media'),
      width: '9rem',
      render: (row) => <GuideChip detail={mediaDetail(t, row.hasMedia)} />,
    },
    {
      id: 'published',
      header: t('guides:detail.published'),
      width: '8rem',
      render: (row) => <span className="text-brand-ink/70">{row.published.value}</span>,
    },
    {
      id: 'updated',
      header: t('guides:detail.updated'),
      width: '8rem',
      render: (row) => <span className="text-brand-ink/70">{row.updated.value}</span>,
    },
  ];

  return (
    <ListViewResults
      mode={mode}
      cards={
        <CardGrid>
          {items.map((item) => (
            <GuideCard key={item.id} item={item} onOpen={() => onOpen(item)} />
          ))}
        </CardGrid>
      }
      list={
        <div className="clm-entity-list">
          {items.map((item) => (
            <GuideListRow key={item.id} item={item} onOpen={() => onOpen(item)} />
          ))}
        </div>
      }
      table={
        <RowTable
          columns={columns}
          rows={items}
          rowKey={(row) => row.id}
          onRowOpen={onOpen}
          minWidth="62rem"
        />
      }
    />
  );
}
