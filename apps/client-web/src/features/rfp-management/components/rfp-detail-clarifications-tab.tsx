import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import {
  useProposalClarifications,
  useRfpProposalClarifications,
} from '../../proposals/api/queries.js';
import type { ProposalClarificationItem } from '../../proposals/api/proposals-clarifications-api.js';
import { isOpenClarificationStatus } from '../lib/clarification-messages.js';
import { RfpVendorClarificationsPanel } from './rfp-vendor-clarifications-panel.js';

function vendorKey(item: ProposalClarificationItem): string {
  return item.vendor?.id?.trim() || item.vendor?.name?.trim() || '__unknown__';
}

function vendorLabel(
  item: ProposalClarificationItem,
  fallback: string,
): string {
  return item.vendor?.name?.trim() || fallback;
}

function groupByVendor(
  list: ProposalClarificationItem[],
): Map<string, ProposalClarificationItem[]> {
  const map = new Map<string, ProposalClarificationItem[]>();
  for (const item of list) {
    const key = vendorKey(item);
    const bucket = map.get(key) ?? [];
    bucket.push(item);
    map.set(key, bucket);
  }
  return map;
}

function splitOpenAnswered(items: ProposalClarificationItem[]): {
  open: ProposalClarificationItem[];
  answered: ProposalClarificationItem[];
} {
  const open: ProposalClarificationItem[] = [];
  const answered: ProposalClarificationItem[] = [];
  for (const item of items) {
    if (isOpenClarificationStatus(item.status)) open.push(item);
    else answered.push(item);
  }
  return { open, answered };
}

function ClarificationLane({
  rfpId,
  title,
  items,
  unknownVendor,
  canRespond,
}: {
  rfpId: string;
  title: string;
  items: ProposalClarificationItem[];
  unknownVendor: string;
  canRespond: boolean;
}) {
  const { t } = useTranslation();
  const { open, answered } = splitOpenAnswered(items);
  const byVendorOpen = groupByVendor(open);
  const byVendorAnswered = groupByVendor(answered);

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-brand-ink">
        {title}{' '}
        <span className="text-[11px] font-medium text-brand-ink/55">
          ({items.length})
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-brand-muted">
          {t('rfp:detail.clarifications.emptyLane', {
            defaultValue: 'No clarifications in this group.',
          })}
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-brand-ink/70">
              {t('rfp:detail.clarifications.open', {
                defaultValue: 'Open',
              })}{' '}
              <span className="text-[11px] font-medium text-brand-ink/55">
                ({open.length})
              </span>
            </h3>
            {open.length === 0 ? (
              <p className="text-sm text-brand-muted">
                {t('rfp:detail.clarifications.noOpen', {
                  defaultValue: 'No open clarifications.',
                })}
              </p>
            ) : (
              [...byVendorOpen.entries()].map(([key, vendorItems]) => (
                <RfpVendorClarificationsPanel
                  key={`open-${key}`}
                  rfpId={rfpId}
                  vendorName={vendorLabel(vendorItems[0]!, unknownVendor)}
                  items={vendorItems}
                  loading={false}
                  canRespond={canRespond}
                />
              ))
            )}
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-brand-ink/70">
              {t('rfp:detail.clarifications.answered', {
                defaultValue: 'Answered / closed',
              })}{' '}
              <span className="text-[11px] font-medium text-brand-ink/55">
                ({answered.length})
              </span>
            </h3>
            {answered.length === 0 ? (
              <p className="text-sm text-brand-muted">
                {t('rfp:detail.clarifications.noAnswered', {
                  defaultValue: 'No answered clarifications.',
                })}
              </p>
            ) : (
              [...byVendorAnswered.entries()].map(([key, vendorItems]) => (
                <RfpVendorClarificationsPanel
                  key={`answered-${key}`}
                  rfpId={rfpId}
                  vendorName={vendorLabel(vendorItems[0]!, unknownVendor)}
                  items={vendorItems}
                  loading={false}
                  canRespond={false}
                />
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function RfpDetailClarificationsTab({
  rfpId,
  canRespond,
  enabled,
}: {
  rfpId: string;
  canRespond: boolean;
  enabled: boolean;
}) {
  const { t } = useTranslation();
  const vendorQuestionsQuery = useProposalClarifications(rfpId, { enabled });
  const evaluatorClarificationsQuery = useRfpProposalClarifications(rfpId, {
    enabled,
  });
  const vendorToOwnerItems = vendorQuestionsQuery.data?.items ?? [];
  const evaluatorToVendorItems =
    evaluatorClarificationsQuery.data?.items ?? [];
  const totalCount = vendorToOwnerItems.length + evaluatorToVendorItems.length;

  const unknownVendor = t('rfp:detail.attachments.unknownVendor', {
    defaultValue: 'Vendor',
  });

  if (vendorQuestionsQuery.isPending || evaluatorClarificationsQuery.isPending) {
    return (
      <Card className="border-brand-border shadow-md">
        <p className="px-3 py-4 text-sm text-brand-muted sm:px-4">
          {t('common:loading', { defaultValue: 'Loading…' })}
        </p>
      </Card>
    );
  }

  if (vendorQuestionsQuery.isError || evaluatorClarificationsQuery.isError) {
    return (
      <Card className="border-brand-border shadow-md">
        <p className="px-3 py-4 text-sm text-danger sm:px-4">
          {(vendorQuestionsQuery.error instanceof Error
            ? vendorQuestionsQuery.error.message
            : null) ||
            (evaluatorClarificationsQuery.error instanceof Error
              ? evaluatorClarificationsQuery.error.message
              : t('rfp:sim.clarifications.empty', {
                  defaultValue: 'No clarifications.',
                }))}
        </p>
      </Card>
    );
  }

  if (!totalCount) {
    return (
      <Card className="border-brand-border shadow-md">
        <p className="px-3 py-4 text-sm text-brand-muted sm:px-4">
          {t('rfp:sim.clarifications.empty', {
            defaultValue: 'No clarifications.',
          })}
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <ClarificationLane
        rfpId={rfpId}
        title={t('rfp:sim.direction.vendor_to_owner', {
          defaultValue: 'Vendor → RFP Owner',
        })}
        items={vendorToOwnerItems}
        unknownVendor={unknownVendor}
        canRespond={canRespond}
      />
      <ClarificationLane
        rfpId={rfpId}
        title={t('rfp:sim.direction.evaluator_to_vendor', {
          defaultValue: 'Evaluator → Vendor',
        })}
        items={evaluatorToVendorItems}
        unknownVendor={unknownVendor}
        canRespond={false}
      />
    </div>
  );
}
