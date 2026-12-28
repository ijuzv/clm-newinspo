import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { PuzzlePieceIcon } from '@heroicons/react/24/outline';
import { ErrorPage, Input, Tab } from '../../../components/ui/index.js';
import {
  EmptyPanel,
  Page,
  PageHeader,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { listConnectorTypes, type AdminConnectorType } from '../api.js';
import {
  formatCategoryLabel,
  iconForCode,
  matchesCatalogQuery,
  publisherForCode,
  sortCategories,
} from '../lib/catalog-display.js';

export function ConnectorsListPage() {
  const list = useQuery({
    queryKey: ['admin-connector-types'],
    queryFn: () => listConnectorTypes(),
  });
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');

  const categories = useMemo(() => {
    const set = new Set((list.data ?? []).map((t) => t.category));
    return sortCategories([...set]);
  }, [list.data]);

  const tabItems = useMemo(
    () => [
      { id: 'all', label: 'All' },
      ...categories.map((code) => ({
        id: code,
        label: formatCategoryLabel(code),
      })),
    ],
    [categories],
  );

  const filtered = useMemo(() => {
    return (list.data ?? []).filter((type) => {
      if (categoryFilter !== 'all' && type.category !== categoryFilter) {
        return false;
      }
      return matchesCatalogQuery(type, query);
    });
  }, [list.data, categoryFilter, query]);

  return (
    <Page>
      <PageHeader
        icon={PuzzlePieceIcon}
        eyebrow="Connector Management"
        title="Connectors"
        description="Platform connector catalog. Opt tenants into types from each tenant's Connectors tab."
      />

      {list.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : null}

      {list.isError ? (
        <ErrorPage error={list.error} onRetry={() => void list.refetch()} />
      ) : null}

      {!list.isLoading && !list.isError && (list.data?.length ?? 0) === 0 ? (
        <EmptyPanel
          title="No connector types"
          description="Run admin Flyway V6 to seed the catalog."
        />
      ) : null}

      {!list.isLoading && !list.isError && (list.data?.length ?? 0) > 0 ? (
        <>
          <div className="ui-toolbar">
            <div className="ui-toolbar-start">
              <Input
                aria-label="Search connectors"
                placeholder="Search connectors, publishers, or categories…"
                value={search}
                onChange={setSearch}
                searchAction={{
                  label: 'Search',
                  onPress: () => setQuery(search),
                }}
              />
            </div>
            <div className="ui-toolbar-end">
              <Tab
                items={tabItems}
                value={categoryFilter}
                onChange={setCategoryFilter}
                aria-label="Filter by category"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyPanel
              title="No matches"
              description="Try a different category or search term."
            />
          ) : (
            <div className="tenant-card-list">
              {filtered.map((type) => (
                <CatalogCard key={type.id} type={type} />
              ))}
            </div>
          )}
        </>
      ) : null}
    </Page>
  );
}

function CatalogCard({ type }: { type: AdminConnectorType }) {
  const Icon = iconForCode(type.code);
  const publisher = publisherForCode(type.code);
  const categoryLabel = formatCategoryLabel(type.category);

  return (
    <article className="tenant-card" aria-label={type.label}>
      <div className="tenant-card-top">
        <div className="tenant-card-identity">
          <span className="tenant-card-avatar" aria-hidden>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="tenant-card-heading">
              <span className="tenant-card-title">{type.label}</span>
              <div className="tenant-card-badges">
                {type.hasDefaultConfig ? (
                  <StatusBadge
                    status="provisioned"
                    label="Platform credentials"
                  />
                ) : null}
              </div>
            </div>
            <p className="tenant-card-domain">
              <span>{publisher}</span>
              <span className="tenant-card-dot" aria-hidden />
              <span>{categoryLabel}</span>
              <span className="tenant-card-dot" aria-hidden />
              <span className="admin-mono">{type.code}</span>
            </p>
            {type.description ? (
              <p className="tenant-card-domain line-clamp-2">
                {type.description}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="tenant-card-stats">
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">Category</span>
          <span className="tenant-card-stat-value">{categoryLabel}</span>
        </div>
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">Publisher</span>
          <span className="tenant-card-stat-value">{publisher}</span>
        </div>
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">Credentials</span>
          <span className="tenant-card-stat-value">
            {type.hasDefaultConfig ? 'Platform' : 'Tenant'}
          </span>
        </div>
      </div>
    </article>
  );
}
