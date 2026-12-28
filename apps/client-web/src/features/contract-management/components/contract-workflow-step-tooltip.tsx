import React from 'react';
import { useTranslation } from '@clm/language';
import { Badge } from '../../form-builder/ui/badge.js';
import { formatAppDateTime } from '../../../lib/datetime/format-app-date.js';
import type { WorkflowStepTooltipData } from '../lib/workflow-step-meta.js';

type Props = {
  data: WorkflowStepTooltipData;
};

/** Rich hover card — only renders rows that have real values. */
export function ContractWorkflowStepTooltip({
  data,
}: Props): React.ReactElement {
  const { t } = useTranslation();
  const rows: Array<{ label: string; value: string }> = [];

  if (data.roleName) {
    rows.push({
      label: t('contracts:tooltipRole'),
      value: data.roleName,
    });
  }
  if (data.actorName) {
    rows.push({
      label: t('contracts:tooltipActor'),
      value: data.actorName,
    });
  }
  if (data.at) {
    rows.push({
      label: t('contracts:tooltipWhen'),
      value: formatAppDateTime(data.at),
    });
  }

  return (
    <div className="w-72 max-w-[min(18rem,calc(100vw-1rem))] rounded-xl border border-brand-border bg-clm-surface dark:bg-clm-surface p-3.5 shadow-lg">
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-2">
          <p className="text-sm font-semibold leading-snug text-foreground">
            {data.title}
          </p>
          {data.approverType ? (
            <Badge
              variant="outline"
              className="w-fit max-w-full whitespace-normal break-words border-sky-200 bg-sky-50 px-2.5 py-1 text-[10px] font-medium leading-snug text-sky-800"
              title={data.approverType}
            >
              {data.approverType}
            </Badge>
          ) : null}
        </div>
        <p className="mt-0.5 text-[11px] text-brand-muted">
          {t('contracts:tooltipStageDetails')}
        </p>
      </div>
      {
        rows.length > 0 ? (
          <dl className="mt-2 space-y-1.5 border-t border-brand-border pt-2">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-start justify-between gap-3 text-xs"
              >
                <dt className="shrink-0 text-brand-muted">{row.label}</dt>
                <dd className="min-w-0 text-end font-medium text-foreground">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null
      }
    </div >
  );
}
