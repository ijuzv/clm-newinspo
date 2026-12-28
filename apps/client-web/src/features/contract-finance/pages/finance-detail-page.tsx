import { useMemo, useState } from 'react';
import { useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { BanknotesIcon } from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import {
  EmptyState,
  ListViewResults,
  ListViewSwitcher,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import {
  FeatureScrollPage,
  FeatureScrollPageSimple,
  KpiStrip,
  ProcurementPageLink,
  ProcurementToolbar,
} from '../../rfp-management/components/procurement-ui.js';
import { useFinanceDetail } from '../api/queries.js';
import {
  PoInvoiceCard,
  PoInvoiceListRow,
  PoInvoiceTable,
} from '../components/po-invoice-panel.js';

function money(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function ContractFinanceDetailPage() {
  const { t } = useTranslation();
  const { contractId } = useParams({ strict: false }) as { contractId: string };
  const { data, isLoading, error } = useFinanceDetail(contractId);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useListViewMode();

  const purchaseOrders = data?.purchaseOrders ?? [];

  const filteredPos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return purchaseOrders;
    return purchaseOrders.filter(
      (po) =>
        po.reference.toLowerCase().includes(q) ||
        po.description.toLowerCase().includes(q) ||
        po.invoices.some((inv) => inv.reference.toLowerCase().includes(q)),
    );
  }, [purchaseOrders, search]);

  if (isLoading) {
    return (
      <FeatureScrollPageSimple demo>
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      </FeatureScrollPageSimple>
    );
  }

  if (error || !data) {
    return (
      <FeatureScrollPageSimple demo>
        <p className="text-sm text-danger">
          {t('contractFinance:errors.notFound')}
        </p>
      </FeatureScrollPageSimple>
    );
  }

  const remaining = data.budgetAmount - data.paidAmount;
  const pct =
    data.budgetAmount > 0
      ? Math.round((data.paidAmount / data.budgetAmount) * 100)
      : 0;

  const kpis = [
    {
      label: t('contractFinance:fields.budget'),
      value: money(data.budgetAmount, data.budgetCurrency),
      accent: 'default' as const,
    },
    {
      label: t('contractFinance:fields.committed'),
      value: money(data.committedAmount, data.budgetCurrency),
      accent: 'sky' as const,
    },
    {
      label: t('contractFinance:fields.invoiced'),
      value: money(data.invoicedAmount, data.budgetCurrency),
      accent: 'amber' as const,
    },
    {
      label: t('contractFinance:fields.paid'),
      value: money(data.paidAmount, data.budgetCurrency),
      hint: `${t('contractFinance:fields.remaining')}: ${money(remaining, data.budgetCurrency)} · ${t('contractFinance:detail.utilization', { pct })}`,
      accent: 'emerald' as const,
    },
  ];

  return (
    <FeatureScrollPage
      demo
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={data.title}
          description={`${data.reference} · ${data.vendorName}`}
          icon={BanknotesIcon}
          backTo="/contract-finance"
          actions={
            <ProcurementPageLink
              to="/contract-repository/$submissionId"
              params={{ submissionId: data.repositoryId }}
            >
              {t('contractFinance:viewRepository')}
            </ProcurementPageLink>
          }
        />
      }
    >
      <KpiStrip items={kpis} />

      <div className="flex flex-col gap-1">
        <h2 className="clm-section-title text-lg text-brand-ink">
          {t('contractFinance:detail.poMapping')}
        </h2>
        <p className="text-sm text-brand-ink/55">
          {t('contractFinance:detail.budgetHint')}
        </p>
      </div>

      <ProcurementToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('contractFinance:detail.searchPoPlaceholder')}
        statusFilter=""
        onStatusFilterChange={() => undefined}
        statusOptions={[]}
        filterAllLabel=""
        trailing={<ListViewSwitcher value={viewMode} onChange={setViewMode} />}
      />

      {filteredPos.length > 0 ? (
        <ListViewResults
          mode={viewMode}
          cards={
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredPos.map((po) => (
                <PoInvoiceCard key={po.id} po={po} />
              ))}
            </div>
          }
          list={
            <div className="clm-entity-list">
              {filteredPos.map((po) => (
                <PoInvoiceListRow key={po.id} po={po} />
              ))}
            </div>
          }
          table={<PoInvoiceTable pos={filteredPos} />}
        />
      ) : (
        <EmptyState
          message={
            purchaseOrders.length === 0
              ? t('contractFinance:po.empty')
              : t('contractFinance:detail.noPoMatches')
          }
        />
      )}
    </FeatureScrollPage>
  );
}
