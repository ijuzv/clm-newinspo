import { useMemo, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  EyeIcon,
  FunnelIcon,
  PlusIcon,
  ReceiptRefundIcon,
} from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  FeatureScrollPage,
  KpiStrip,
  ProcurementToolbar,
} from '../../rfp-management/components/procurement-ui.js';
import {
  EmptyState,
  ListViewResults,
  ListViewSwitcher,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import {
  ReimbursementCard,
  ReimbursementListRow,
} from '../components/reimbursement-card.js';
import { ReimbursementStatusBadge } from '../components/reimbursement-status-badge.js';
import { ReimbursementFilterSidebar } from '../filters/reimbursement-filter-sidebar.js';
import {
  EMPTY_REIMBURSEMENT_FILTERS,
  countActiveReimbursementFilters,
  hasActiveReimbursementFilters,
  type ReimbursementListFilters,
} from '../filters/reimbursement-list-filters.js';
import { formatDate, money } from '../lib/format.js';
import { useReimbursements } from '../lib/store.js';

export function ReimbursementListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const rows = useReimbursements();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<ReimbursementListFilters>(
    EMPTY_REIMBURSEMENT_FILTERS,
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewMode, setViewMode] = useListViewMode();

  const requestors = useMemo(() => {
    const set = new Set(rows.map((r) => r.requestorName));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filtersActive = hasActiveReimbursementFilters(filters);
  const activeFilterCount = countActiveReimbursementFilters(filters);

  const kpis = useMemo(() => {
    const pending = rows.filter(
      (r) => r.status === 'UNDER_REVIEW' || r.status === 'SUBMITTED',
    ).length;
    const approved = rows.filter((r) => r.status === 'APPROVED').length;
    const rejected = rows.filter((r) => r.status === 'REJECTED').length;
    return [
      {
        label: t('reimbursement:stats.total'),
        value: rows.length,
        accent: 'default' as const,
      },
      {
        label: t('reimbursement:stats.pending'),
        value: pending,
        accent: 'amber' as const,
      },
      {
        label: t('reimbursement:stats.approved'),
        value: approved,
        accent: 'emerald' as const,
      },
      {
        label: t('reimbursement:stats.rejected'),
        value: rejected,
        accent: 'violet' as const,
      },
    ];
  }, [rows, t]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q) {
        const hay = [
          r.requestNumber,
          r.requestorName,
          r.department,
          r.description,
          t(`reimbursement:types.${r.type}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.type && r.type !== filters.type) return false;
      if (filters.status && r.status !== filters.status) return false;
      if (filters.requestor && r.requestorName !== filters.requestor) {
        return false;
      }
      const dateKey = (r.submittedAt ?? r.createdAt).slice(0, 10);
      if (filters.dateFrom && dateKey < filters.dateFrom) return false;
      if (filters.dateTo && dateKey > filters.dateTo) return false;
      return true;
    });
  }, [rows, search, filters, t]);

  function goDetail(id: string) {
    void navigate({
      to: '/reimbursement/$reimbursementId',
      params: { reimbursementId: id },
    });
  }

  return (
    <FeatureScrollPage
      demo
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={t('reimbursement:title')}
          description={t('reimbursement:description')}
          icon={ReceiptRefundIcon}
          actions={
            <Button asChild size="sm" className="w-full sm:w-auto">
              <Link to="/reimbursement/new">
                <PlusIcon className="me-1.5 h-4 w-4" />
                {t('reimbursement:actions.add')}
              </Link>
            </Button>
          }
        />
      }
    >
      {rows.length > 0 ? <KpiStrip items={kpis} /> : null}

      <ProcurementToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('reimbursement:list.searchPlaceholder')}
        statusFilter=""
        onStatusFilterChange={() => undefined}
        statusOptions={[]}
        filterAllLabel=""
        trailing={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            {filtersActive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 w-full cursor-pointer sm:w-auto"
                onClick={() => setFilters(EMPTY_REIMBURSEMENT_FILTERS)}
              >
                {t('reimbursement:filters.clear')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 w-full cursor-pointer sm:w-auto"
              onClick={() => setFilterOpen(true)}
            >
              <FunnelIcon className="me-1.5 h-4 w-4" aria-hidden />
              {t('reimbursement:filters.button')}
              {activeFilterCount > 0 ? (
                <span className="ms-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-primary/30 bg-primary/15 px-1 text-[10px] font-semibold text-primary">
                  {activeFilterCount}
                </span>
              ) : null}
            </Button>
            <ListViewSwitcher value={viewMode} onChange={setViewMode} />
          </div>
        }
      />

      {filtered.length > 0 ? (
        <ListViewResults
          mode={viewMode}
          cards={
            <section className="grid grid-cols-1 gap-3">
              {filtered.map((row) => (
                <ReimbursementCard key={row.id} row={row} />
              ))}
            </section>
          }
          list={
            <div className="clm-entity-list">
              {filtered.map((row) => (
                <ReimbursementListRow key={row.id} row={row} />
              ))}
            </div>
          }
          table={
            <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border bg-clm-surface">
              <table className="min-w-[56rem] text-start text-sm">
                <thead className="border-b border-brand-border text-xs uppercase text-brand-ink/55">
                  <tr>
                    <th className="px-3 py-2.5">
                      {t('reimbursement:fields.requestNumber')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('reimbursement:fields.type')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('reimbursement:fields.requestor')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('reimbursement:fields.department')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('reimbursement:fields.amount')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('reimbursement:fields.submittedAt')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('reimbursement:fields.status')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('reimbursement:list.action')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-brand-border/60 last:border-0 hover:bg-brand-hover/40"
                    >
                      <td className="px-3 py-2.5 font-mono text-xs text-brand">
                        {row.requestNumber}
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink/70">
                        {t(`reimbursement:types.${row.type}`)}
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink/70">
                        {row.requestorName}
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink/70">
                        {row.department}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {money(row.amount, row.currency)}
                      </td>
                      <td className="px-3 py-2.5">
                        {formatDate(row.submittedAt ?? row.createdAt)}
                      </td>
                      <td className="px-3 py-2.5">
                        <ReimbursementStatusBadge status={row.status} />
                      </td>
                      <td className="px-3 py-2.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => goDetail(row.id)}
                        >
                          <EyeIcon className="me-1.5 h-4 w-4" />
                          {t('reimbursement:list.view')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          }
        />
      ) : (
        <EmptyState
          message={
            rows.length === 0
              ? t('reimbursement:empty')
              : t('reimbursement:list.noMatches')
          }
        />
      )}

      <ReimbursementFilterSidebar
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        value={filters}
        requestors={requestors}
        onApply={setFilters}
        onClear={() => setFilters(EMPTY_REIMBURSEMENT_FILTERS)}
      />
    </FeatureScrollPage>
  );
}
