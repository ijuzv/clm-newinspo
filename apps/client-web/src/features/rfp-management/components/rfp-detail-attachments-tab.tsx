import { useMemo, useState, type ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  ArrowDownTrayIcon,
  ChevronDownIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import { Button } from '../../form-builder/ui/button.js';
import { toast } from '../../form-builder/lib/toast.js';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../form-builder/ui/collapsible.js';
import { cn } from '../../form-builder/lib/utils.js';
import { ClarificationAttachmentList } from '../../proposals/components/clarification-attachment-list.js';
import { ProposalAttachmentFileList } from '../../proposals/components/proposal-attachment-file-list.js';
import { useProposalClarifications } from '../../proposals/api/queries.js';
import type {
  ProposalClarificationDocument,
  ProposalClarificationItem,
} from '../../proposals/api/proposals-clarifications-api.js';
import {
  rfpFormApi,
  type RfpDetailAttachment,
  type RfpDetailField,
  type RfpDetailInvitation,
  type RfpDetailProposal,
} from '../api/rfp-form-api.js';
import { rfpKeys } from '../api/queries.js';
import type { RfpListTab } from '../lib/rfp-list-tabs.js';
import {
  buildRfpAttachmentGroups,
  countRfpAttachmentFiles,
} from '../lib/rfp-attachment-groups.js';
import {
  hasVendorClarificationActivity,
  proposalMayHaveDocuments,
} from '../lib/rfp-attachment-fetch.js';

function AccordionSection({
  title,
  count,
  defaultOpen = false,
  children,
}: {
  title: string;
  count: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="overflow-hidden rounded-lg border border-brand-border"
    >
      <CollapsibleTrigger className="flex w-full cursor-pointer items-center gap-2 bg-brand-hover/80 px-3 py-2.5 text-start hover:bg-brand-hover/80 sm:px-4">
        <span className="min-w-0 flex-1 text-sm font-semibold text-brand-ink/70">
          {title}
        </span>
        <span className="shrink-0 text-[11px] font-medium text-brand-ink/55">
          {count}
        </span>
        <ChevronDownIcon
          className={cn(
            'h-4 w-4 shrink-0 text-brand-muted transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-brand-border px-3 py-2.5 sm:px-4">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

type ClarificationDocGroup = {
  key: string;
  categoryName: string;
  documents: ProposalClarificationDocument[];
};

function groupClarificationDocsByCategory(
  items: ProposalClarificationItem[],
  uncategorizedLabel: string,
): ClarificationDocGroup[] {
  const byKey = new Map<string, ClarificationDocGroup>();
  for (const item of items) {
    for (const doc of item.documents ?? []) {
      const categoryId = doc.categoryId?.trim();
      const categoryName = doc.categoryName?.trim();
      const key = categoryId || categoryName || '__none__';
      const label = categoryName || categoryId || uncategorizedLabel;
      const existing = byKey.get(key);
      if (existing) {
        existing.documents.push(doc);
        continue;
      }
      byKey.set(key, { key, categoryName: label, documents: [doc] });
    }
  }
  return [...byKey.values()].sort((a, b) =>
    a.categoryName.localeCompare(b.categoryName, undefined, {
      sensitivity: 'base',
    }),
  );
}

function downloadBlob(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = fileName;
    a.rel = 'noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function RfpDetailAttachmentsTab({
  rfpId,
  tabType,
  attachments,
  details,
  proposals,
  invitations = [],
  enabled,
}: {
  rfpId: string;
  tabType?: RfpListTab;
  attachments: RfpDetailAttachment[];
  details: RfpDetailField[];
  proposals: RfpDetailProposal[];
  invitations?: RfpDetailInvitation[];
  enabled: boolean;
}) {
  const { t } = useTranslation();
  const [downloadAllBusy, setDownloadAllBusy] = useState(false);
  const rfpGroups = useMemo(
    () => buildRfpAttachmentGroups(attachments, details),
    [attachments, details],
  );
  const rfpFileCount = countRfpAttachmentFiles(rfpGroups);

  const proposalsForDocs = useMemo(
    () => proposals.filter((p) => proposalMayHaveDocuments(p.proposalStatus)),
    [proposals],
  );
  const fetchClarifications =
    enabled && hasVendorClarificationActivity(invitations);

  const clarificationsQuery = useProposalClarifications(rfpId, {
    enabled: fetchClarifications,
  });
  const clarificationGroups = useMemo(
    () =>
      groupClarificationDocsByCategory(
        clarificationsQuery.data?.items ?? [],
        t('rfp:detail.attachments.uncategorized', {
          defaultValue: 'Uncategorized',
        }),
      ),
    [clarificationsQuery.data?.items, t],
  );
  const clarificationDocCount = clarificationGroups.reduce(
    (n, g) => n + g.documents.length,
    0,
  );

  const proposalDocQueries = useQueries({
    queries: proposalsForDocs.map((p) => ({
      queryKey: rfpKeys.proposalDetail(rfpId, p.id, tabType),
      queryFn: () => rfpFormApi.getProposalDetail(rfpId, p.id, tabType),
      enabled: enabled && Boolean(rfpId) && Boolean(p.id),
    })),
  });

  const proposalVendorGroups = proposalsForDocs
    .map((p, i) => {
      const docs = proposalDocQueries[i]?.data?.documents ?? [];
      return {
        proposalId: p.id,
        vendorName:
          p.name?.trim() ||
          t('rfp:detail.attachments.unknownVendor', {
            defaultValue: 'Vendor',
          }),
        files: docs.map((d) => ({
          id: d.id,
          name: d.name,
          downloadUrl: d.downloadUrl,
        })),
      };
    })
    .filter((g) => g.files.length > 0);

  const proposalFileCount = proposalVendorGroups.reduce(
    (n, g) => n + g.files.length,
    0,
  );
  const proposalDocsLoading = proposalDocQueries.some((q) => q.isPending);

  const hasAnything =
    rfpFileCount > 0 || proposalFileCount > 0 || clarificationDocCount > 0;
  const hasDownloadableFiles =
    rfpGroups.some((group) => group.files.some((file) => Boolean(file.downloadUrl))) ||
    proposalVendorGroups.some((group) =>
      group.files.some((file) => Boolean(file.downloadUrl)),
    ) ||
    clarificationGroups.some((group) =>
      group.documents.some((doc) => Boolean(doc.downloadUrl)),
    );

  async function handleDownloadAll(): Promise<void> {
    setDownloadAllBusy(true);
    try {
      const { blob, fileName } = await rfpFormApi.downloadAttachmentsZip(
        rfpId,
        tabType,
      );
      downloadBlob(blob, fileName || `${rfpId}.zip`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('rfp:detail.attachments.downloadFailed', {
              defaultValue: 'Download failed',
            }),
      );
    } finally {
      setDownloadAllBusy(false);
    }
  }

  if (
    enabled &&
    !hasAnything &&
    !proposalDocsLoading &&
    !clarificationsQuery.isPending
  ) {
    return (
      <Card className="border-brand-border shadow-md">
        <p className="px-3 py-4 text-sm text-brand-muted sm:px-4">
          {t('rfp:detail.attachments.empty', {
            defaultValue: 'No attachments or documents.',
          })}
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      {hasDownloadableFiles ? (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="outline"
            disabled={downloadAllBusy}
            onClick={() => void handleDownloadAll()}
          >
            <ArrowDownTrayIcon className="h-4 w-4" aria-hidden />
            {t('rfp:detail.attachments.downloadAll', {
              defaultValue: 'Download all',
            })}
          </Button>
        </div>
      ) : null}

      <AccordionSection
        title={t('rfp:detail.attachments.rfpDocuments', {
          defaultValue: 'RFP documents',
        })}
        count={rfpFileCount}
        defaultOpen
      >
        {rfpFileCount === 0 ? (
          <p className="text-sm text-brand-muted">
            {t('rfp:detail.attachments.noRfpDocuments', {
              defaultValue: 'No RFP documents.',
            })}
          </p>
        ) : (
          <div className="space-y-3">
            {rfpGroups.map((group) => (
              <div key={group.fieldKey} className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink/55">
                  {group.label}
                </p>
                <ProposalAttachmentFileList files={group.files} />
              </div>
            ))}
          </div>
        )}
      </AccordionSection>

      <AccordionSection
        title={t('rfp:detail.attachments.proposalDocuments', {
          defaultValue: 'Proposal documents',
        })}
        count={proposalFileCount}
        defaultOpen={proposalFileCount > 0}
      >
        {proposalDocsLoading && proposalFileCount === 0 ? (
          <p className="text-sm text-brand-muted">
            {t('common:loading', { defaultValue: 'Loading…' })}
          </p>
        ) : proposalFileCount === 0 ? (
          <p className="text-sm text-brand-muted">
            {t('rfp:detail.attachments.noProposalDocuments', {
              defaultValue: 'No proposal documents.',
            })}
          </p>
        ) : (
          <div className="space-y-3">
            {proposalVendorGroups.map((group) => (
              <div key={group.proposalId} className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink/55">
                  {group.vendorName}
                </p>
                <ProposalAttachmentFileList files={group.files} />
              </div>
            ))}
          </div>
        )}
      </AccordionSection>

      <AccordionSection
        title={t('rfp:detail.attachments.clarificationDocuments', {
          defaultValue: 'Clarification documents',
        })}
        count={clarificationDocCount}
        defaultOpen={clarificationDocCount > 0}
      >
        {clarificationsQuery.isPending && clarificationDocCount === 0 ? (
          <p className="text-sm text-brand-muted">
            {t('common:loading', { defaultValue: 'Loading…' })}
          </p>
        ) : clarificationDocCount === 0 ? (
          <p className="text-sm text-brand-muted">
            {t('rfp:detail.attachments.noClarificationDocuments', {
              defaultValue: 'No clarification documents.',
            })}
          </p>
        ) : (
          <div className="space-y-3">
            {clarificationGroups.map((group) => (
              <div key={group.key} className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink/55">
                  {group.categoryName}
                </p>
                <ClarificationAttachmentList
                  documents={group.documents}
                  hideCategory
                />
              </div>
            ))}
          </div>
        )}
      </AccordionSection>
    </div>
  );
}
