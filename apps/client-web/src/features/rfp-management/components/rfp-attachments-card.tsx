import { useMemo, useState } from 'react';
import {
  ArrowDownTrayIcon,
  DocumentIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import { toast } from '../../form-builder/lib/toast.js';
import {
  downloadFromUrl,
  fileNameFromDownloadUrl,
} from '../../contract-management/lib/download-from-url.js';
import type {
  RfpDetailAttachment,
  RfpDetailField,
} from '../api/rfp-form-api.js';
import type { OverviewRow } from '../lib/rfp-overview-fields.js';
import {
  buildRfpAttachmentGroups,
  countRfpAttachmentFiles,
  type RfpAttachmentFile,
  type RfpAttachmentGroup,
} from '../lib/rfp-attachment-groups.js';

function isSupportingDocumentsGroup(group: RfpAttachmentGroup): boolean {
  const key = group.fieldKey.trim().toLowerCase();
  if (key === 'supporting_documents' || key === 'supportingdocuments') {
    return true;
  }
  return group.label.trim().toLowerCase() === 'supporting documents';
}

async function handleDownload(file: RfpAttachmentFile): Promise<void> {
  if (!file.downloadUrl) return;
  await downloadFromUrl(
    file.downloadUrl,
    file.name || fileNameFromDownloadUrl(file.downloadUrl),
  );
}

function FileRow({ file }: { file: RfpAttachmentFile }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  return (
    <li className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2 py-1.5">
      <DocumentIcon className="h-4 w-4 shrink-0 text-brand-ink/45" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
        {file.name?.trim() ||
          (file.downloadUrl ? fileNameFromDownloadUrl(file.downloadUrl) : '') ||
          'Document'}
      </span>
      {file.downloadUrl ? (
        <button
          type="button"
          disabled={busy}
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-brand-muted hover:bg-brand-hover hover:text-foreground disabled:opacity-50"
          title={t('contracts:downloadFile', { defaultValue: 'Download' })}
          aria-label={t('contracts:downloadFile', { defaultValue: 'Download' })}
          onClick={() => {
            setBusy(true);
            void handleDownload(file)
              .catch(() => {
                toast.error(
                  t('rfp:errors.downloadFailed', {
                    defaultValue: 'Download failed',
                  }),
                );
              })
              .finally(() => setBusy(false));
          }}
        >
          <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </li>
  );
}

function GroupBlock({
  group,
  fullWidth,
}: {
  group: RfpAttachmentGroup;
  fullWidth?: boolean;
}) {
  return (
    <div className={fullWidth ? 'col-span-full w-full min-w-0 space-y-1.5' : 'space-y-1.5'}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink/55">
        {group.label}
      </p>
      <ul
        className={
          fullWidth
            ? 'grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3'
            : 'space-y-1'
        }
      >
        {group.files.map((file) => (
          <FileRow key={file.id} file={file} />
        ))}
      </ul>
    </div>
  );
}

/** Sim fallback: filename strings only (no download URLs). */
function SimRowsList({ rows }: { rows: OverviewRow[] }) {
  const files = rows.filter((row) => row.value && row.value !== '—');
  return (
    <ul className="space-y-1">
      {files.map((file) => (
        <li
          key={file.key}
          className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2 py-1.5"
        >
          <DocumentIcon
            className="h-4 w-4 shrink-0 text-brand-ink/45"
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
            {file.value}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Prefer `attachments` from GET /rfp/:id/detail (one row per file, with download).
 * `rows` is the sim/overview fallback when API attachments are not passed.
 */
export function RfpAttachmentsCard({
  attachments,
  details = [],
  rows,
}: {
  attachments?: RfpDetailAttachment[];
  details?: RfpDetailField[];
  rows?: OverviewRow[];
}) {
  const { t } = useTranslation();
  const groups = useMemo(
    () =>
      attachments?.length
        ? buildRfpAttachmentGroups(attachments, details)
        : [],
    [attachments, details],
  );
  const { primaryGroups, supportingGroup } = useMemo(() => {
    const supporting =
      groups.find((g) => isSupportingDocumentsGroup(g)) ?? null;
    return {
      primaryGroups: groups.filter((g) => !isSupportingDocumentsGroup(g)),
      supportingGroup: supporting,
    };
  }, [groups]);

  const useApi = groups.length > 0;
  const simFiles = (rows ?? []).filter((row) => row.value && row.value !== '—');
  const total = useApi ? countRfpAttachmentFiles(groups) : simFiles.length;

  return (
    <Card className="w-full min-w-0 border-brand-border shadow-md">
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1 sm:px-4">
        <h2 className="text-sm font-semibold text-brand-ink/55">
          {t('rfp:sim.attachments')}
        </h2>
        <span className="text-[11px] font-medium text-brand-ink/55">
          {t('rfp:sim.attachmentCount', { count: total })}
        </span>
      </div>
      <div className="space-y-3 px-3 pt-1 pb-3 sm:px-4">
        {total === 0 ? (
          <p className="text-sm text-brand-muted">{t('rfp:sim.noAttachments')}</p>
        ) : useApi ? (
          <>
            {primaryGroups.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {primaryGroups.map((g) => (
                  <GroupBlock key={g.fieldKey} group={g} />
                ))}
              </div>
            ) : null}
            {supportingGroup ? (
              <GroupBlock group={supportingGroup} fullWidth />
            ) : null}
          </>
        ) : (
          <SimRowsList rows={rows ?? []} />
        )}
      </div>
    </Card>
  );
}
