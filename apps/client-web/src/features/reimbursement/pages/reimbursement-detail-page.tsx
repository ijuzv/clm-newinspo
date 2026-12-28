import { useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  DocumentIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  DetailItem,
  FeatureScrollPage,
  FeatureScrollPageSimple,
  FormSection,
} from '../../rfp-management/components/procurement-ui.js';
import { toastSuccess } from '../../user-management/components/shared/toast-feedback.js';
import { ReimbursementActionDialog } from '../components/reimbursement-action-dialog.js';
import { ReimbursementStatusBadge } from '../components/reimbursement-status-badge.js';
import { ReimbursementWorkflowPanel } from '../components/reimbursement-workflow-panel.js';
import { formatDate, formatFileSize, money } from '../lib/format.js';
import {
  approveStep,
  rejectReimbursement,
  referBackReimbursement,
  useReimbursement,
} from '../lib/store.js';

type ActionKind = 'approve' | 'reject' | 'refer_back';

export function ReimbursementDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { reimbursementId } = useParams({ strict: false }) as {
    reimbursementId: string;
  };
  const row = useReimbursement(reimbursementId);
  const [action, setAction] = useState<ActionKind | null>(null);

  if (!row) {
    return (
      <FeatureScrollPageSimple demo>
        <p className="text-sm text-danger">
          {t('reimbursement:errors.notFound')}
        </p>
        <Link
          to="/reimbursement"
          className="mt-2 inline-block text-sm text-brand underline"
        >
          {t('reimbursement:title')}
        </Link>
      </FeatureScrollPageSimple>
    );
  }

  const canApprove =
    row.status === 'UNDER_REVIEW' || row.status === 'SUBMITTED';
  const canEdit =
    row.status === 'DRAFT' || row.status === 'REFER_BACK';

  function handleActionConfirm(comment: string) {
    if (!row || !action) return;
    if (action === 'approve') {
      approveStep(row.id, comment);
      toastSuccess(t('reimbursement:toasts.approved'));
    } else if (action === 'reject') {
      rejectReimbursement(row.id, comment);
      toastSuccess(t('reimbursement:toasts.rejected'));
    } else {
      referBackReimbursement(row.id, comment);
      toastSuccess(t('reimbursement:toasts.referredBack'));
    }
    setAction(null);
  }

  return (
    <FeatureScrollPage
      demo
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={row.requestNumber}
          description={t(`reimbursement:types.${row.type}`)}
          backTo="/reimbursement"
          status={<ReimbursementStatusBadge status={row.status} />}
          actions={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              {canEdit ? (
                <>
                  <Button asChild size="sm" className="w-full sm:w-auto">
                    <Link
                      to="/reimbursement/$reimbursementId/edit"
                      params={{ reimbursementId: row.id }}
                    >
                      <PencilSquareIcon className="me-1.5 h-4 w-4" />
                      {t('reimbursement:actions.edit')}
                    </Link>
                  </Button>
                  {row.status === 'REFER_BACK' ? (
                    <Button
                      size="sm"
                      className="w-full sm:w-auto"
                      onClick={() =>
                        void navigate({
                          to: '/reimbursement/$reimbursementId/edit',
                          params: { reimbursementId: row.id },
                        })
                      }
                    >
                      {t('reimbursement:actions.resubmit')}
                    </Button>
                  ) : null}
                </>
              ) : null}
              {canApprove ? (
                <>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="w-full sm:w-auto"
                    onClick={() => setAction('reject')}
                  >
                    {t('reimbursement:actions.reject')}
                  </Button>
                  <Button
                    size="sm"
                    variant="warning"
                    className="w-full sm:w-auto"
                    onClick={() => setAction('refer_back')}
                  >
                    {t('reimbursement:actions.referBack')}
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    className="w-full sm:w-auto"
                    onClick={() => setAction('approve')}
                  >
                    {t('reimbursement:actions.approve')}
                  </Button>
                </>
              ) : null}
            </div>
          }
        />
      }
    >
      <p className="text-sm text-brand-ink/55">
        {row.requestorName}
        <span className="text-brand-ink/35"> · </span>
        {row.department}
        <span className="text-brand-ink/35"> · </span>
        <span className="tabular-nums font-medium text-brand-ink">
          {money(row.amount, row.currency)}
        </span>
      </p>

      {row.referBackReason ? (
        <div
          className="rounded-lg border border-violet-200 border-l-4 border-l-violet-400 bg-violet-50 px-3 py-2 text-sm text-violet-950"
          role="status"
        >
          <p className="font-semibold">
            {t('reimbursement:detail.referBackReason')}
          </p>
          <p className="mt-0.5">{row.referBackReason}</p>
        </div>
      ) : null}

      {row.rejectionReason ? (
        <div
          className="rounded-lg border border-red-200 border-l-4 border-l-red-400 bg-red-50 px-3 py-2 text-sm text-red-950"
          role="status"
        >
          <p className="font-semibold">
            {t('reimbursement:detail.rejectionReason')}
          </p>
          <p className="mt-0.5">{row.rejectionReason}</p>
        </div>
      ) : null}

      <ReimbursementWorkflowPanel
        type={row.type}
        status={row.status}
        steps={row.workflowSteps}
        activity={row.activity}
        submitted={Boolean(row.submittedAt)}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(16rem,1fr)]">
      <FormSection title={t('reimbursement:detail.overview')}>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem
            label={t('reimbursement:fields.requestNumber')}
            value={row.requestNumber}
          />
          <DetailItem
            label={t('reimbursement:fields.type')}
            value={t(`reimbursement:types.${row.type}`)}
          />
          <DetailItem
            label={t('reimbursement:fields.requestor')}
            value={row.requestorName}
          />
          <DetailItem
            label={t('reimbursement:fields.department')}
            value={row.department}
          />
          <DetailItem
            label={t('reimbursement:fields.expenseDate')}
            value={formatDate(row.expenseDate)}
          />
          <DetailItem
            label={t('reimbursement:fields.status')}
            value={<ReimbursementStatusBadge status={row.status} />}
          />
          <DetailItem
            label={t('reimbursement:fields.amount')}
            value={money(row.amount, row.currency)}
          />
          <DetailItem
            label={t('reimbursement:fields.currency')}
            value={row.currency}
          />
          <DetailItem
            label={t('reimbursement:fields.paymentMethod')}
            value={t(`reimbursement:paymentMethods.${row.paymentMethod}`)}
          />
          <DetailItem
            label={t('reimbursement:fields.businessPurpose')}
            value={row.businessPurpose}
            fullWidth
          />
          <DetailItem
            label={t('reimbursement:fields.description')}
            value={row.description}
            fullWidth
          />
        </dl>
      </FormSection>

      <FormSection title={t('reimbursement:detail.documents')}>
        {row.documents.length === 0 ? (
          <p className="text-sm text-brand-ink/50">
            {t('reimbursement:documents.empty')}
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
                    {doc.sizeBytes ? ` · ${formatFileSize(doc.sizeBytes)}` : ''}
                    {` · ${formatDate(doc.uploadedAt)}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </FormSection>
      </div>

      <FormSection title={t('reimbursement:detail.expenseItems')}>
        <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border">
          <table className="text-start text-sm">
            <thead className="border-b border-brand-border bg-brand-hover text-xs uppercase text-brand-ink/55">
              <tr>
                <th className="px-3 py-2.5">
                  {t('reimbursement:fields.itemDate')}
                </th>
                <th className="px-3 py-2.5">
                  {t('reimbursement:fields.category')}
                </th>
                <th className="px-3 py-2.5">
                  {t('reimbursement:fields.itemDescription')}
                </th>
                <th className="px-3 py-2.5">
                  {t('reimbursement:fields.itemAmount')}
                </th>
              </tr>
            </thead>
            <tbody>
              {row.expenseItems.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-brand-border/60 last:border-0"
                >
                  <td className="px-3 py-2.5">{formatDate(item.date)}</td>
                  <td className="px-3 py-2.5">{item.category}</td>
                  <td className="px-3 py-2.5 text-brand-ink/70">
                    {item.description}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">
                    {money(item.amount, row.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm font-semibold text-brand-ink">
          {t('reimbursement:fields.total')}:{' '}
          <span className="tabular-nums">
            {money(row.amount, row.currency)}
          </span>
        </p>
      </FormSection>

      <ReimbursementActionDialog
        open={Boolean(action)}
        kind={action}
        row={row}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
        onConfirm={handleActionConfirm}
      />
    </FeatureScrollPage>
  );
}
