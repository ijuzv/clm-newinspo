import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { fetchRegistrationReviews } from '../../tenant-management/api/tenants-api.js';
import {
  Card,
  ErrorPage,
  Input,
  Select,
  Table,
  ViewSwitcher,
} from '../../../components/ui/index.js';
import {
  EmptyPanel,
  Page,
  PageHeader,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { useListViewMode } from '../../tenant-management/components/list-view-mode.js';
import { moduleIcon } from '../../../lib/shell/module-icons.js';

export function RegistrationReviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending_review');
  const [view, setView] = useListViewMode('table');
  const RegistrationsIcon = moduleIcon('ClipboardDocumentCheckIcon');

  const query = useQuery({
    queryKey: ['registrations'],
    queryFn: fetchRegistrationReviews,
  });

  const rows = useMemo(() => {
    const list = query.data ?? [];
    const q = appliedSearch.trim().toLowerCase();
    return list.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        r.displayId.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q)
      );
    });
  }, [query.data, appliedSearch, statusFilter]);

  function openRow(id: string) {
    void navigate({
      to: '/organizations/registrations/$registrationId',
      params: { registrationId: id },
    });
  }

  return (
    <Page>
      <PageHeader
        icon={RegistrationsIcon}
        title={t('organizationOnboarding:registrationReview.title')}
        description={t('organizationOnboarding:registrationReview.description')}
      />

      <div className="ui-toolbar">
        <div className="ui-toolbar-start">
          <Input
            aria-label="Search registrations"
            placeholder="Search registrations…"
            value={search}
            onChange={setSearch}
            searchAction={{
              label: 'Search',
              onPress: () => setAppliedSearch(search),
            }}
          />
        </div>
        <div className="ui-toolbar-end">
          <Select
            filter
            aria-label="Status filter"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'all', label: 'All statuses' },
              { id: 'pending_review', label: 'Pending review' },
              { id: 'approved', label: 'Approved' },
              { id: 'rejected', label: 'Rejected' },
              { id: 'clarification', label: 'Clarification' },
            ]}
          />
          <ViewSwitcher value={view} onChange={setView} />
        </div>
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : query.isError ? (
        <ErrorPage
          compact
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyPanel
          title={t('organizationOnboarding:registrationReview.empty')}
          description={t('organizationOnboarding:registrationReview.emptyHint')}
        />
      ) : view === 'cards' ? (
        <div className="ui-card-grid">
          {rows.map((r) => (
            <Card
              key={r.id}
              title={r.name}
              description={`${r.displayId} · ${r.slug}`}
              badge={<StatusBadge status={r.status} />}
              meta={
                <>
                  <span>{r.regionName}</span>
                  <span className="min-w-0 max-w-full truncate" title={r.email}>
                    {r.email}
                  </span>
                </>
              }
              onClick={() => openRow(r.id)}
            />
          ))}
        </div>
      ) : view === 'list' ? (
        <div className="ui-entity-list">
          {rows.map((r) => (
            <button
              key={r.id}
              type="button"
              className="tenant-list-row"
              onClick={() => openRow(r.id)}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="tenant-list-row-title">{r.name}</p>
                  <StatusBadge status={r.status} />
                </div>
                <p className="tenant-list-row-sub truncate" title={r.email}>
                  {r.displayId} · {r.email}
                </p>
                <div className="tenant-list-row-meta">
                  {r.regionName ? (
                    <span className="tenant-list-meta-chip">{r.regionName}</span>
                  ) : null}
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <Table
          empty="No registrations match."
          onRowClick={openRow}
          columns={[
            { key: 'displayId', label: 'ID' },
            { key: 'name', label: 'Name' },
            { key: 'status', label: 'Status' },
          ]}
          rows={rows.map((r) => ({
            id: r.id,
            cells: {
              displayId: r.displayId,
              name: (
                <div>
                  <div>{r.name}</div>
                  <div
                    className="truncate text-xs text-[var(--admin-muted)]"
                    title={r.email}
                  >
                    {r.email}
                  </div>
                </div>
              ),
              status: <StatusBadge status={r.status} />,
            },
          }))}
        />
      )}
    </Page>
  );
}
