import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PresentationChartLineIcon } from '@heroicons/react/24/outline';
import { Surface } from '@heroui/react';
import { PageHeader } from '../../../components/layout/page.js';
import {
  FeatureScrollPage,
  FeatureScrollPageSimple,
} from '../../rfp-management/components/procurement-ui.js';
import { InvestmentForm } from '../components/investment-form.js';
import { useInvestment } from '../lib/store.js';

export function InvestmentFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { investmentId?: string };
  const investmentId =
    typeof params.investmentId === 'string' ? params.investmentId : undefined;
  const existing = useInvestment(investmentId ?? '');
  const isEdit = Boolean(investmentId);

  if (isEdit && !existing) {
    return (
      <FeatureScrollPageSimple demo>
        <p className="text-sm text-danger">{t('investments:errors.notFound')}</p>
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
              ? t('investments:form.editTitle')
              : t('investments:form.createTitle')
          }
          description={t('investments:description')}
          icon={PresentationChartLineIcon}
          backTo={
            investmentId
              ? `/investments/${investmentId}`
              : '/investments'
          }
        />
      }
    >
      <Surface className="overflow-visible rounded-xl border border-brand-border bg-clm-surface p-6">
        <InvestmentForm
          investment={existing}
          onCancel={() => {
            if (investmentId) {
              void navigate({
                to: '/investments/$investmentId',
                params: { investmentId },
              });
            } else {
              void navigate({ to: '/investments' });
            }
          }}
          onSaved={(id) => {
            if (isEdit) {
              void navigate({
                to: '/investments/$investmentId',
                params: { investmentId: id },
              });
            } else {
              void navigate({ to: '/investments' });
            }
          }}
        />
      </Surface>
    </FeatureScrollPage>
  );
}
