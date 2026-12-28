import { useMemo, type ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import type {
  RfpDetailAttachment,
  RfpDetailField,
} from '../api/rfp-form-api.js';
import { overviewRows } from '../lib/rfp-overview-fields.js';
import { RfpAttachmentsCard } from './rfp-attachments-card.js';
import { RfpDetailsCard, RfpOverviewCard } from './rfp-overview-card.js';

export function RfpOverviewTab({
  payload,
  schema,
  attachments,
  details,
  extra,
  fallback = true,
  hideCriteriaSection = false,
  hideAttachmentsSection = false,
}: {
  payload: Record<string, unknown>;
  schema: unknown;
  /** When set, Attachments card uses API files + download. */
  attachments?: RfpDetailAttachment[];
  details?: RfpDetailField[];
  extra?: ReactNode;
  /** false = API values only (real detail). true = sim placeholders. */
  fallback?: boolean;
  /** Hide criteria card when a separate criteria table is shown. */
  hideCriteriaSection?: boolean;
  /** Hide attachments card (e.g. proposal detail moves files to Attachments tab). */
  hideAttachmentsSection?: boolean;
}) {
  const { t } = useTranslation();
  const opts = { fallback };
  const basic = useMemo(
    () => overviewRows(payload, schema, 'basic', opts),
    [payload, schema, fallback],
  );
  const documents = useMemo(
    () =>
      hideAttachmentsSection
        ? []
        : overviewRows(payload, schema, 'documents', opts),
    [payload, schema, fallback, hideAttachmentsSection],
  );
  const requirements = useMemo(
    () => overviewRows(payload, schema, 'requirements', opts),
    [payload, schema, fallback],
  );
  const timeline = useMemo(
    () => overviewRows(payload, schema, 'timeline', opts),
    [payload, schema, fallback],
  );
  const budget = useMemo(
    () => overviewRows(payload, schema, 'budget', opts),
    [payload, schema, fallback],
  );
  const criteria = useMemo(
    () =>
      hideCriteriaSection
        ? []
        : overviewRows(payload, schema, 'criteria', opts),
    [payload, schema, fallback, hideCriteriaSection],
  );

  return (
    <div className="space-y-2">
      <div className="flex w-full min-w-0 flex-col gap-2">
        <RfpOverviewCard rows={basic} />
        {hideAttachmentsSection ? null : (
          <RfpAttachmentsCard
            attachments={attachments}
            details={details}
            rows={attachments?.length ? undefined : documents}
          />
        )}
      </div>
      {requirements.length || timeline.length || budget.length ? (
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
          {requirements.length ? (
            <RfpDetailsCard
              className="h-full"
              title={t('rfp:sim.sections.requirements')}
              rows={requirements}
              columns={2}
            />
          ) : null}
          {timeline.length || budget.length ? (
            <div className="flex min-h-0 flex-col gap-2">
              {timeline.length ? (
                <RfpDetailsCard
                  title={t('rfp:sim.sections.timeline')}
                  rows={timeline}
                  columns={1}
                />
              ) : null}
              {budget.length ? (
                <RfpDetailsCard
                  title={t('rfp:sim.sections.budget')}
                  rows={budget}
                  columns={1}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {extra}
      {criteria.length ? (
        <RfpDetailsCard
          title={t('rfp:sim.sections.criteria')}
          rows={criteria}
        />
      ) : null}
    </div>
  );
}
