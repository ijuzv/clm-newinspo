import { useState } from 'react';
import {
  ArrowDownTrayIcon,
  DocumentIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { toast } from '../../form-builder/lib/toast.js';
import {
  downloadFromUrl,
  fileNameFromDownloadUrl,
} from '../../contract-management/lib/download-from-url.js';

export type AttachmentFileRow = {
  id: string;
  name: string | null;
  downloadUrl: string | null;
};

async function handleDownload(file: AttachmentFileRow): Promise<void> {
  if (!file.downloadUrl) return;
  await downloadFromUrl(
    file.downloadUrl,
    file.name?.trim() ||
      fileNameFromDownloadUrl(file.downloadUrl) ||
      'document',
  );
}

function FileRow({ file }: { file: AttachmentFileRow }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const name =
    file.name?.trim() ||
    (file.downloadUrl ? fileNameFromDownloadUrl(file.downloadUrl) : null) ||
    'Document';

  return (
    <li className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2 py-1.5">
      <DocumentIcon className="h-4 w-4 shrink-0 text-brand-ink/45" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
        {name}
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
                  t('proposals:detail.downloadFailed', {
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

export function ProposalAttachmentFileList({
  files,
}: {
  files: AttachmentFileRow[];
}) {
  if (!files.length) return null;
  return (
    <ul className="space-y-1">
      {files.map((file) => (
        <FileRow key={file.id} file={file} />
      ))}
    </ul>
  );
}
