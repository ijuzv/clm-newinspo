import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  DocumentIcon,
  PencilSquareIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  DetailItem,
  FeatureScrollPage,
  FeatureScrollPageSimple,
  FormSection,
} from '../../rfp-management/components/procurement-ui.js';
import { toastSuccess } from '../../user-management/components/shared/toast-feedback.js';
import { InvestmentStatusBadge } from '../components/investment-status-badge.js';
import {
  formatDate,
  formatFileSize,
  money,
  remainingPeriodLabel,
} from '../lib/format.js';
import {
  deleteInvestment,
  recordViewed,
  useInvestment,
} from '../lib/store.js';

export function InvestmentDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { investmentId } = useParams({ strict: false }) as {
    investmentId: string;
  };
  const row = useInvestment(investmentId);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (investmentId) recordViewed(investmentId);
  }, [investmentId]);

  if (!row) {
    return (
      <FeatureScrollPageSimple demo>
        <p className="text-sm text-danger">{t('investments:errors.notFound')}</p>
        <Link
          to="/investments"
          className="mt-2 inline-block text-sm text-brand underline"
        >
          {t('investments:title')}
        </Link>
      </FeatureScrollPageSimple>
    );
  }

  function handleDelete() {
    deleteInvestment(row!.id);
    setConfirmOpen(false);
    toastSuccess(t('investments:toasts.deleted'));
    void navigate({ to: '/investments' });
  }

  return (
    <FeatureScrollPage
      demo
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={t('investments:detail.title')}
          description={row.name}
          backTo="/investments"
          status={<InvestmentStatusBadge status={row.status} />}
          actions={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <Button asChild size="sm" className="w-full sm:w-auto">
                <Link
                  to="/investments/$investmentId/edit"
                  params={{ investmentId: row.id }}
                >
                  <PencilSquareIcon className="me-1.5 h-4 w-4" />
                  {t('investments:actions.edit')}
                </Link>
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="w-full sm:w-auto"
                onClick={() => setConfirmOpen(true)}
              >
                <TrashIcon className="me-1.5 h-4 w-4" />
                {t('investments:actions.delete')}
              </Button>
            </div>
          }
        />
      }
    >
      <p className="text-sm text-brand-ink/55">
        {t(`investments:types.${row.type}`)}
        <span className="text-brand-ink/35"> · </span>
        {row.provider}
        <span className="text-brand-ink/35"> · </span>
        <span className="font-mono text-brand">{row.investmentNumber}</span>
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(16rem,1fr)]">
        <FormSection title={t('investments:detail.overview')}>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DetailItem
              label={t('investments:fields.name')}
              value={row.name}
            />
            <DetailItem
              label={t('investments:fields.type')}
              value={t(`investments:types.${row.type}`)}
            />
            <DetailItem
              label={t('investments:fields.provider')}
              value={row.provider}
            />
            <DetailItem
              label={t('investments:fields.referenceNumber')}
              value={row.referenceNumber || '—'}
            />
            <DetailItem
              label={t('investments:fields.status')}
              value={<InvestmentStatusBadge status={row.status} />}
            />
            <DetailItem
              label={t('investments:fields.description')}
              value={row.description || '—'}
              fullWidth
            />
          </dl>
        </FormSection>

        <FormSection title={t('investments:documents.title')}>
          {row.documents.length === 0 ? (
            <p className="text-sm text-brand-ink/50">
              {t('investments:documents.empty')}
            </p>
          ) : (
            <ul className="divide-y divide-brand-border rounded-xl border border-brand-border">
              {row.documents.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-start gap-3 px-3 py-2.5 text-sm"
                >
                  <DocumentIcon
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink/45"
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-brand-ink">{doc.name}</p>
                    <p className="text-xs text-brand-ink/50">
                      {doc.type || 'file'}
                      {doc.sizeBytes
                        ? ` · ${formatFileSize(doc.sizeBytes)}`
                        : ''}
                      {` · ${formatDate(doc.uploadedAt)}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </FormSection>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <FormSection title={t('investments:detail.financial')}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <DetailItem
              label={t('investments:fields.amount')}
              value={money(row.amount, row.currency)}
            />
            <DetailItem
              label={t('investments:fields.currency')}
              value={row.currency}
            />
            <DetailItem
              label={t('investments:fields.interestRate')}
              value={
                row.interestRate == null ? '—' : `${row.interestRate}%`
              }
            />
            <DetailItem
              label={t('investments:fields.expectedReturn')}
              value={
                row.expectedReturn == null
                  ? '—'
                  : money(row.expectedReturn, row.currency)
              }
            />
          </dl>
        </FormSection>

        <FormSection title={t('investments:detail.period')}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <DetailItem
              label={t('investments:fields.investmentDate')}
              value={formatDate(row.investmentDate)}
            />
            <DetailItem
              label={t('investments:fields.maturityDate')}
              value={formatDate(row.maturityDate)}
            />
            <DetailItem
              label={t('investments:fields.remainingPeriod')}
              value={remainingPeriodLabel(row.maturityDate, t)}
              fullWidth
            />
          </dl>
        </FormSection>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('investments:confirm.deleteTitle')}
        description={t('investments:confirm.deleteBody')}
        confirmLabel={t('investments:actions.deleteInvestment')}
        cancelLabel={t('common:cancel')}
        variant="destructive"
        onConfirm={handleDelete}
      />
    </FeatureScrollPage>
  );
}
