import { useMemo, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  FunnelIcon,
  PlusIcon,
  PresentationChartLineIcon,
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
  InvestmentCard,
  InvestmentListRow,
} from '../components/investment-card.js';
import { InvestmentStatusBadge } from '../components/investment-status-badge.js';
import { InvestmentFilterSidebar } from '../filters/investment-filter-sidebar.js';
import {
  EMPTY_INVESTMENT_FILTERS,
  countActiveInvestmentFilters,
  hasActiveInvestmentFilters,
  type InvestmentListFilters,
} from '../filters/investment-list-filters.js';
import {
  formatCompactMoney,
  formatDate,
  isUpcomingMaturity,
  money,
} from '../lib/format.js';
import { useInvestments } from '../lib/store.js';

export function InvestmentListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const rows = useInvestments();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<InvestmentListFilters>(
    EMPTY_INVESTMENT_FILTERS,
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewMode, setViewMode] = useListViewMode();

  const providers = useMemo(() => {
    const set = new Set(rows.map((r) => r.provider));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filtersActive = hasActiveInvestmentFilters(filters);
  const activeFilterCount = countActiveInvestmentFilters(filters);

  const kpis = useMemo(() => {
    const active = rows.filter((r) => r.status === 'ACTIVE').length;
    const matured = rows.filter((r) => r.status === 'MATURED').length;
    const upcoming = rows.filter((r) => isUpcomingMaturity(r)).length;
    const maturityAttention = matured + upcoming;
    const inrRows = rows.filter((r) => r.currency === 'INR');
    const totalAmount =
      inrRows.length > 0
        ? inrRows.reduce((s, r) => s + r.amount, 0)
        : rows.reduce((s, r) => s + r.amount, 0);
    const primaryCurrency =
      inrRows.length > 0 ? 'INR' : (rows[0]?.currency ?? 'INR');
    return [
      {
        label: t('investments:stats.total'),
        value: rows.length,
        accent: 'default' as const,
      },
      {
        label: t('investments:stats.active'),
        value: active,
        accent: 'emerald' as const,
      },
      {
        label: t('investments:stats.totalAmount'),
        value: formatCompactMoney(totalAmount, primaryCurrency),
        accent: 'amber' as const,
      },
      {
        label: t('investments:stats.maturityAttention'),
        value: maturityAttention,
        accent: 'violet' as const,
      },
    ];
  }, [rows, t]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q) {
        const hay = [
          r.name,
          r.investmentNumber,
          r.provider,
          r.referenceNumber,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.type && r.type !== filters.type) return false;
      if (filters.status && r.status !== filters.status) return false;
      if (filters.provider && r.provider !== filters.provider) return false;
      if (filters.currency && r.currency !== filters.currency) return false;
      if (filters.investmentDate && r.investmentDate !== filters.investmentDate)
        return false;
      if (filters.maturityDate && r.maturityDate !== filters.maturityDate)
        return false;
      return true;
    });
  }, [rows, search, filters]);

  return (
    <FeatureScrollPage
      demo
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={t('investments:title')}
          description={t('investments:description')}
          icon={PresentationChartLineIcon}
          actions={
            <Button asChild size="sm" className="w-full sm:w-auto">
              <Link to="/investments/new">
                <PlusIcon className="me-1.5 h-4 w-4" />
                {t('investments:actions.add')}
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
        searchPlaceholder={t('investments:list.searchPlaceholder')}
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
                onClick={() => setFilters(EMPTY_INVESTMENT_FILTERS)}
              >
                {t('investments:filters.clear')}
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
              {t('investments:filters.button')}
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
                <InvestmentCard key={row.id} row={row} />
              ))}
            </section>
          }
          list={
            <div className="clm-entity-list">
              {filtered.map((row) => (
                <InvestmentListRow key={row.id} row={row} />
              ))}
            </div>
          }
          table={
            <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border bg-clm-surface">
              <table className="min-w-[52rem] text-start text-sm">
                <thead className="border-b border-brand-border text-xs uppercase text-brand-ink/55">
                  <tr>
                    <th className="px-3 py-2.5">
                      {t('investments:fields.name')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('investments:fields.type')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('investments:fields.provider')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('investments:fields.amount')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('investments:fields.investmentDate')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('investments:fields.maturityDate')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('investments:fields.status')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr
                      key={row.id}
                      role="link"
                      tabIndex={0}
                      className="cursor-pointer border-b border-brand-border/60 last:border-0 hover:bg-brand-hover/40"
                      onClick={() =>
                        void navigate({
                          to: '/investments/$investmentId',
                          params: { investmentId: row.id },
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          void navigate({
                            to: '/investments/$investmentId',
                            params: { investmentId: row.id },
                          });
                        }
                      }}
                    >
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-brand-ink">{row.name}</p>
                        <p className="font-mono text-xs text-brand">
                          {row.investmentNumber}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink/70">
                        {t(`investments:types.${row.type}`)}
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink/70">
                        {row.provider}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {money(row.amount, row.currency)}
                      </td>
                      <td className="px-3 py-2.5">
                        {formatDate(row.investmentDate)}
                      </td>
                      <td className="px-3 py-2.5">
                        {formatDate(row.maturityDate)}
                      </td>
                      <td className="px-3 py-2.5">
                        <InvestmentStatusBadge status={row.status} />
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
              ? t('investments:empty')
              : t('investments:list.noMatches')
          }
        />
      )}

      <InvestmentFilterSidebar
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        value={filters}
        providers={providers}
        onApply={setFilters}
        onClear={() => setFilters(EMPTY_INVESTMENT_FILTERS)}
      />
    </FeatureScrollPage>
  );
}
