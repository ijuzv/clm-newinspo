import { useMemo, useState, type ReactNode } from 'react';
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
import type { ProposalClarificationItem } from '../api/proposals-clarifications-api.js';
import type { ProposalDocument } from '../api/types.js';
import { proposalsApi } from '../api/proposals-api.js';
import { accumulateClarificationCategories } from '../lib/accumulate-clarification-categories.js';
import { ClarificationAttachmentList } from './clarification-attachment-list.js';
import { ProposalAttachmentFileList } from './proposal-attachment-file-list.js';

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

export function ProposalAttachmentsTab({
  proposalId,
  rfpAttachments,
  proposalDocuments,
  vendorQuestions,
  proposalClarifications,
}: {
  proposalId: string;
  rfpAttachments: ProposalDocument[];
  proposalDocuments: ProposalDocument[];
  vendorQuestions: ProposalClarificationItem[];
  proposalClarifications: ProposalClarificationItem[];
}) {
  const { t } = useTranslation();
  const [downloadAllBusy, setDownloadAllBusy] = useState(false);
  const categoryGroups = useMemo(
    () =>
      accumulateClarificationCategories(
        vendorQuestions,
        proposalClarifications,
      ),
    [vendorQuestions, proposalClarifications],
  );

  const rfpFiles = useMemo(
    () =>
      rfpAttachments.map((a) => ({
        id: a.id,
        name: a.originalFileName,
        downloadUrl: a.downloadUrl,
      })),
    [rfpAttachments],
  );
  const proposalFiles = useMemo(
    () =>
      proposalDocuments.map((d) => ({
        id: d.id,
        name: d.originalFileName,
        downloadUrl: d.downloadUrl,
      })),
    [proposalDocuments],
  );

  const hasAnything =
    rfpFiles.length > 0 ||
    proposalFiles.length > 0 ||
    categoryGroups.length > 0;
  const hasDownloadableFiles =
    rfpFiles.some((file) => Boolean(file.downloadUrl)) ||
    proposalFiles.some((file) => Boolean(file.downloadUrl)) ||
    categoryGroups.some((group) =>
      group.documents.some((doc) => Boolean(doc.downloadUrl)),
    );

  async function handleDownloadAll(): Promise<void> {
    setDownloadAllBusy(true);
    try {
      const { blob, fileName } =
        await proposalsApi.downloadAttachmentsZip(proposalId);
      downloadBlob(blob, fileName || `${proposalId}-attachments.zip`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('proposals:detail.downloadFailed', {
              defaultValue: 'Download failed',
            }),
      );
    } finally {
      setDownloadAllBusy(false);
    }
  }

  if (!hasAnything) {
    return (
      <Card className="border-brand-border shadow-md">
        <p className="px-3 py-4 text-sm text-brand-muted sm:px-4">
          {t('proposals:detail.noAttachments', {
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
            {t('proposals:detail.downloadAll', {
              defaultValue: 'Download all',
            })}
          </Button>
        </div>
      ) : null}

      {rfpFiles.length > 0 ? (
        <AccordionSection
          title={t('proposals:detail.rfpDocuments', {
            defaultValue: 'RFP Documents',
          })}
          count={rfpFiles.length}
          defaultOpen
        >
          <ProposalAttachmentFileList files={rfpFiles} />
        </AccordionSection>
      ) : null}

      {proposalFiles.length > 0 ? (
        <AccordionSection
          title={t('proposals:detail.proposalDocuments', {
            defaultValue: 'Proposal Documents',
          })}
          count={proposalFiles.length}
          defaultOpen
        >
          <ProposalAttachmentFileList files={proposalFiles} />
        </AccordionSection>
      ) : null}

      {categoryGroups.map((group) => (
        <AccordionSection
          key={group.categoryId}
          title={group.categoryName}
          count={group.documents.length}
        >
          <ClarificationAttachmentList
            documents={group.documents}
            hideCategory
          />
        </AccordionSection>
      ))}
    </div>
  );
}
