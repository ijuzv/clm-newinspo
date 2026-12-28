import { useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import { RFP_VENDOR_INVITATION_STATUS } from '@clm/workflow';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { formatDate } from '../../proposals/lib/format.js';
import { useProposalClarifications } from '../../proposals/api/queries.js';
import type { ProposalClarificationItem } from '../../proposals/api/proposals-clarifications-api.js';
import { formatEnum } from '../lib/format-field-value.js';
import { formatInvitationClarificationLabel } from '../lib/invitation-clarification-label.js';
import {
  formatInvitationStatusLabel,
  hideInvitationDetailColumns,
  invitationStatusDate,
} from '../lib/invitation-status-date.js';
import type {
  RfpDetailInvitation,
  RfpDetailProposal,
  RfpDetailVendorSummary,
} from '../api/rfp-form-api.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';
import { RfpVendorClarificationsPanel } from './rfp-vendor-clarifications-panel.js';
import { VendorIdentityCell } from './vendor-identity-cell.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';

function invitationTone(status: string | null): string {
  const key = (status ?? '').toLowerCase();
  if (key === RFP_VENDOR_INVITATION_STATUS.RESPONDED) {
    return 'border-sky-200 bg-sky-50 text-sky-800';
  }
  if (key === RFP_VENDOR_INVITATION_STATUS.VIEWED) {
    return 'border-sky-200 bg-sky-50 text-sky-800';
  }
  if (key === RFP_VENDOR_INVITATION_STATUS.DECLINED) {
    return 'border-red-200 bg-red-50 text-red-700';
  }
  if (key === RFP_VENDOR_INVITATION_STATUS.EXPIRED) {
    return 'border-brand-border bg-brand-border text-brand-ink/70';
  }
  if (
    key === RFP_VENDOR_INVITATION_STATUS.OPEN ||
    key === RFP_VENDOR_INVITATION_STATUS.INVITED
  ) {
    return 'border-amber-200 bg-amber-50 text-amber-900';
  }
  return 'border-brand-border bg-brand-hover text-brand-ink/70';
}

function hasClarifications(inv: RfpDetailInvitation): boolean {
  const unanswered = inv.clarifications?.unanswered ?? 0;
  const answered = inv.clarifications?.answered ?? 0;
  return unanswered > 0 || answered > 0;
}

/** Invitations table from GET /rfp/:id/detail `invitations` (+ optional proposals). */
export function RfpInvitationsTable({
  rfpId,
  rfpStatus,
  invitations,
  proposals,
  summary,
  canRespondClarification = false,
}: {
  rfpId?: string;
  rfpStatus?: string | null;
  invitations: RfpDetailInvitation[];
  proposals: RfpDetailProposal[];
  summary?: RfpDetailVendorSummary;
  canRespondClarification?: boolean;
  /** @deprecated Amount column removed — kept for call-site compat. */
  currency?: string | null;
  /** @deprecated View/Select moved to proposals table. */
  isFinalApprover?: boolean;
  /** @deprecated View/Select moved to proposals table. */
  onSelectProposal?: (proposalId: string) => void;
}) {
  const { t } = useTranslation();
  const [viewVendor, setViewVendor] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const showDetailColumns = !hideInvitationDetailColumns(rfpStatus);

  const clarificationsQuery = useProposalClarifications(rfpId ?? '', {
    enabled: Boolean(rfpId && viewVendor),
    vendorId: viewVendor?.id,
  });

  const byVendorId = useMemo(
    () =>
      new Map(
        proposals
          .filter((p) => p.vendorId)
          .map((p) => [p.vendorId as string, p] as const),
      ),
    [proposals],
  );

  const clarificationsByVendor = useMemo(() => {
    const map = new Map<string, ProposalClarificationItem[]>();
    for (const item of clarificationsQuery.data?.items ?? []) {
      const vendorId = item.vendor?.id;
      if (!vendorId) continue;
      const list = map.get(vendorId) ?? [];
      list.push(item);
      map.set(vendorId, list);
    }
    return map;
  }, [clarificationsQuery.data?.items]);

  const viewItems = viewVendor
    ? (clarificationsByVendor.get(viewVendor.id) ?? [])
    : [];

  function openVendor(inv: RfpDetailInvitation): void {
    setViewVendor({ id: inv.vendorId, name: inv.name });
  }

  if (!invitations.length) return null;

  const headers = [
    t('rfp:sim.fields.vendor'),
    t('rfp:detail.code', { defaultValue: 'Code' }),
    t('rfp:sim.fields.status'),
    ...(showDetailColumns
      ? [
          t('rfp:sim.fields.clarifications'),
          t('rfp:sim.fields.submitted'),
          t('rfp:sim.fields.action'),
        ]
      : []),
  ];

  return (
    <>
      <Card className="border-brand-border shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5 pb-1">
          <h2 className="text-sm font-semibold text-brand-ink/55">
            {t('rfp:detail.vendorInvitation', {
              defaultValue: 'Vendor Invitation',
            })}
          </h2>
          {summary && showDetailColumns ? (
            <p className="text-xs text-brand-muted">
              {t('rfp:detail.invitationSummary', {
                defaultValue:
                  '{{total}} invited, {{viewed}} viewed, {{responded}} responded, {{declined}} declined',
                total: summary.totalInvited,
                viewed: summary.viewed,
                responded: summary.responded,
                declined: summary.declined,
              })}
            </p>
          ) : null}
        </div>
        <div className="px-3 pb-3">
          <SimTable headers={headers}>
            {invitations.map((inv) => {
              const proposal = byVendorId.get(inv.vendorId);
              const status = inv.invitationStatus;
              const unanswered = inv.clarifications?.unanswered ?? 0;
              const answered = inv.clarifications?.answered ?? 0;
              const clarifyLabel = formatInvitationClarificationLabel(
                unanswered,
                answered,
                t,
              );
              const showView = hasClarifications(inv);
              const statusDate = invitationStatusDate(inv);

              return (
                <SimTableRow key={inv.id}>
                  <SimTd className="min-w-[12rem] max-w-[16rem]">
                    <VendorIdentityCell
                      name={inv.name}
                      email={inv.email}
                      logoUrl={inv.logoUrl}
                    />
                  </SimTd>
                  <SimTd className="text-brand-muted">{inv.code ?? '—'}</SimTd>
                  <SimTd>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${invitationTone(status)}`}
                    >
                      {formatInvitationStatusLabel(status, formatEnum, t)}
                    </span>
                  </SimTd>
                  {showDetailColumns ? (
                    <>
                      <SimTd>
                        {clarifyLabel ? (
                          <button
                            type="button"
                            className="cursor-pointer text-sm font-medium text-primary hover:underline"
                            onClick={() => openVendor(inv)}
                          >
                            {clarifyLabel}
                          </button>
                        ) : (
                          '—'
                        )}
                      </SimTd>
                      <SimTd>{formatDate(statusDate ?? proposal?.submittedDate)}</SimTd>
                      <SimTd>
                        {showView ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="cursor-pointer"
                            onClick={() => openVendor(inv)}
                          >
                            {t('rfp:sim.actions.viewClarification')}
                          </Button>
                        ) : (
                          '—'
                        )}
                      </SimTd>
                    </>
                  ) : null}
                </SimTableRow>
              );
            })}
          </SimTable>
        </div>
      </Card>

      <RfpSideDrawer
        open={Boolean(viewVendor)}
        onClose={() => setViewVendor(null)}
        size="lg"
        title={t('rfp:sim.clarifications.title', {
          defaultValue: 'Clarifications',
        })}
        description={viewVendor?.name}
      >
        {viewVendor && rfpId ? (
          <RfpVendorClarificationsPanel
            rfpId={rfpId}
            vendorName={viewVendor.name}
            items={viewItems}
            loading={
              clarificationsQuery.isPending ||
              (clarificationsQuery.isFetching && !clarificationsQuery.data)
            }
            errorMessage={
              clarificationsQuery.isError
                ? clarificationsQuery.error instanceof Error
                  ? clarificationsQuery.error.message
                  : t('rfp:sim.clarifications.empty', {
                      defaultValue: 'No clarifications.',
                    })
                : null
            }
            canRespond={canRespondClarification}
          />
        ) : null}
      </RfpSideDrawer>
    </>
  );
}
