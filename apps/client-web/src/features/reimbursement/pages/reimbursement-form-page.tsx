import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { ReceiptRefundIcon } from '@heroicons/react/24/outline';
import { Surface } from '@heroui/react';
import { PageHeader } from '../../../components/layout/page.js';
import {
  FeatureScrollPage,
  FeatureScrollPageSimple,
} from '../../rfp-management/components/procurement-ui.js';
import { ReimbursementForm } from '../components/reimbursement-form.js';
import { useReimbursement } from '../lib/store.js';

export function ReimbursementFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as {
    reimbursementId?: string;
  };
  const reimbursementId =
    typeof params.reimbursementId === 'string'
      ? params.reimbursementId
      : undefined;
  const existing = useReimbursement(reimbursementId ?? '');
  const isEdit = Boolean(reimbursementId);

  if (isEdit && !existing) {
    return (
      <FeatureScrollPageSimple demo>
        <p className="text-sm text-danger">
          {t('reimbursement:errors.notFound')}
        </p>
      </FeatureScrollPageSimple>
    );
  }

  if (
    isEdit &&
    existing &&
    existing.status !== 'DRAFT' &&
    existing.status !== 'REFER_BACK'
  ) {
    return (
      <FeatureScrollPageSimple demo>
        <p className="text-sm text-danger">
          {t('reimbursement:errors.notEditable')}
        </p>
      </FeatureScrollPageSimple>
    );
  }

  return (
    <FeatureScrollPage
      demo
      width="default"
      formSurface
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={
            isEdit
              ? t('reimbursement:form.editTitle')
              : t('reimbursement:form.createTitle')
          }
          description={t('reimbursement:description')}
          icon={ReceiptRefundIcon}
          backTo={
            reimbursementId
              ? `/reimbursement/${reimbursementId}`
              : '/reimbursement'
          }
        />
      }
    >
      <Surface className="overflow-visible rounded-xl border border-brand-border bg-clm-surface p-6">
        <ReimbursementForm
          reimbursement={existing}
          onCancel={() => {
            if (reimbursementId) {
              void navigate({
                to: '/reimbursement/$reimbursementId',
                params: { reimbursementId },
              });
            } else {
              void navigate({ to: '/reimbursement' });
            }
          }}
          onSaved={(id) => {
            void navigate({
              to: '/reimbursement/$reimbursementId',
              params: { reimbursementId: id },
            });
          }}
        />
      </Surface>
    </FeatureScrollPage>
  );
}
