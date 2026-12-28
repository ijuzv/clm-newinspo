import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { BanknotesIcon } from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import {
  KpiStrip,
  FeatureScrollPage,
  ProcurementToolbar,
} from '../../rfp-management/components/procurement-ui.js';
import {
  EmptyState,
  ListViewResults,
  ListViewSwitcher,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import { useFinanceList } from '../api/queries.js';
import {
  FinanceContractCard,
  FinanceContractListRow,
  money,
  utilizationPercent,
} from '../components/finance-contract-card.js';
import { FinanceUtilizationBadge } from '../components/finance-status-badges.js';

export function ContractFinanceListPage() {
  const { t } = useTranslation();
  const { data, isLoading, error } = useFinanceList();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useListViewMode();

  const rows = data ?? [];

  const kpis = useMemo(() => {
    const budget = rows.reduce((s, r) => s + r.budgetAmount, 0);
    const paid = rows.reduce((s, r) => s + r.paidAmount, 0);
    const committed = rows.reduce((s, r) => s + r.committedAmount, 0);
    return [
      {
        label: t('contractFinance:stats.contracts'),
        value: rows.length,
        accent: 'default' as const,
      },
      {
        label: t('contractFinance:stats.budget'),
        value: new Intl.NumberFormat(undefined, { notation: 'compact' }).format(
          budget,
        ),
        accent: 'sky' as const,
      },
      {
        label: t('contractFinance:stats.committed'),
        value: new Intl.NumberFormat(undefined, { notation: 'compact' }).format(
          committed,
        ),
        accent: 'amber' as const,
      },
      {
        label: t('contractFinance:stats.paid'),
        value: new Intl.NumberFormat(undefined, { notation: 'compact' }).format(
          paid,
        ),
        accent: 'emerald' as const,
      },
    ];
  }, [rows, t]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.reference.toLowerCase().includes(q) ||
        r.vendorName.toLowerCase().includes(q),
    );
  }, [rows, search]);

  return (
    <FeatureScrollPage
      demo
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={t('contractFinance:title')}
          description={t('contractFinance:description')}
          icon={BanknotesIcon}
        />
      }
    >
      {!isLoading && rows.length > 0 ? <KpiStrip items={kpis} /> : null}

      <ProcurementToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('contractFinance:list.searchPlaceholder')}
        statusFilter=""
        onStatusFilterChange={() => undefined}
        statusOptions={[]}
        filterAllLabel=""
        trailing={<ListViewSwitcher value={viewMode} onChange={setViewMode} />}
      />

      {isLoading && (
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      )}
      {error && (
        <p className="text-sm text-danger">
          {t('contractFinance:errors.loadFailed')}
        </p>
      )}

      {!isLoading && !error && filtered.length > 0 ? (
        <ListViewResults
          mode={viewMode}
          cards={
            <div className="grid grid-cols-1 gap-3">
              {filtered.map((row) => (
                <FinanceContractCard key={row.id} row={row} />
              ))}
            </div>
          }
          list={
            <div className="clm-entity-list">
              {filtered.map((row) => (
                <FinanceContractListRow key={row.id} row={row} />
              ))}
            </div>
          }
          table={
            <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border bg-clm-surface">
              <table className="text-start text-sm">
                <thead className="border-b border-brand-border text-xs uppercase text-brand-ink/55">
                  <tr>
                    <th className="px-3 py-2.5">
                      {t('contractFinance:list.reference')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('contractFinance:list.contract')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('contractFinance:list.vendor')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('contractFinance:fields.budget')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('contractFinance:fields.paid')}
                    </th>
                    <th className="px-3 py-2.5">
                      {t('contractFinance:list.utilization')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-brand-border/60 last:border-0"
                    >
                      <td className="px-3 py-2.5 font-mono text-xs text-brand">
                        {row.reference}
                      </td>
                      <td className="px-3 py-2.5">
                        <Link
                          to="/contract-finance/$contractId"
                          params={{ contractId: row.id }}
                          className="font-medium text-brand-ink hover:text-brand"
                        >
                          {row.title}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink/70">
                        {row.vendorName}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {money(row.budgetAmount, row.budgetCurrency)}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {money(row.paidAmount, row.budgetCurrency)}
                      </td>
                      <td className="px-3 py-2.5">
                        <FinanceUtilizationBadge
                          percent={utilizationPercent(row)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          }
        />
      ) : null}

      {!isLoading && !error && filtered.length === 0 && (
        <EmptyState
          message={
            rows.length === 0
              ? t('contractFinance:empty')
              : t('contractFinance:list.noMatches')
          }
        />
      )}
    </FeatureScrollPage>
  );
}
