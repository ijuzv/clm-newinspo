import React from 'react';
import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import type { GetFormSubmissionResult } from '../types.js';
import { formatDate } from '../../proposals/lib/format.js';

type Props = {
  submission: GetFormSubmissionResult;
};

function display(value: string | null | undefined): string {
  return value?.trim() ? value : '—';
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/45">
        {label}
      </dt>
      <dd
        className="mt-0.5 truncate text-sm font-medium text-foreground"
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}

export function ContractOverviewCard({
  submission,
}: Props): React.ReactElement {
  const { t } = useTranslation();
  const { summary } = submission;

  return (
    <Card className="h-full border-brand-border shadow-md">
      <div className="px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">
          {t('contracts:contractOverview')}
        </h2>
      </div>
      <dl className="grid grid-cols-1 gap-x-3 gap-y-2 px-3 pt-1 pb-2.5 min-[400px]:grid-cols-2 sm:grid-cols-3">
        <Fact
          label={t('contracts:contractNameAndTemplate', {
            defaultValue: 'Contract Name / Template Name',
          })}
          value={display(
            [submission.title, submission.formTemplateTitle]
              .map((s) => s?.trim())
              .filter(Boolean)
              .filter((s, i, arr) => arr.indexOf(s) === i)
              .join(' / '),
          )}
        />
        <Fact
          label={t('contracts:requestorName')}
          value={display(summary.requestorName)}
        />
        <Fact
          label={t('contracts:requestorEmail')}
          value={display(summary.requestorEmail)}
        />
        <Fact
          label={t('contracts:department')}
          value={display(summary.departmentName ?? summary.departmentCode)}
        />
        <Fact
          label={t('contracts:vendor')}
          value={display(summary.vendorName ?? summary.vendorCode)}
        />
        <Fact
          label={t('contracts:contractStartDate')}
          value={display(formatDate(summary.contractStartDate))}
        />
        <Fact
          label={t('contracts:contractEndDate')}
          value={display(formatDate(summary.contractEndDate))}
        />
        <Fact
          label={t('contracts:value')}
          value={display(summary.contractValue)}
        />
        <Fact
          label={t('contracts:submitted')}
          value={formatDate(submission.createdAt)}
        />
      </dl>
    </Card>
  );
}
