import React, { useMemo, useState } from 'react';
import {
  ArrowDownTrayIcon,
  DocumentIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { ContractSideDrawer } from './contract-side-drawer.js';
import {
  buildAttachmentGroups,
  countAttachmentFiles,
  type AttachmentFileItem,
  type AttachmentGroup,
} from '../lib/attachment-groups.js';
import type { GetFormSubmissionResult } from '../types.js';

type Props = {
  submission: GetFormSubmissionResult;
};

const PREVIEW_GROUPS = 2;
const PREVIEW_FILES = 2;

function FileRow({ file }: { file: AttachmentFileItem }) {
  const { t } = useTranslation();
  return (
    <li className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2 py-1.5">
      <DocumentIcon
        className="h-4 w-4 shrink-0 text-brand-ink/45"
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
        {file.name}
      </span>
      {file.downloadUrl ? (
        <div className="flex shrink-0 items-center gap-0.5">
          <a
            href={file.downloadUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-brand-muted hover:bg-brand-hover hover:text-foreground"
            title={t('contracts:previewFile')}
          >
            <EyeIcon className="h-3.5 w-3.5" aria-hidden />
          </a>
          <a
            href={file.downloadUrl}
            target="_blank"
            rel="noreferrer"
            download
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-brand-muted hover:bg-brand-hover hover:text-foreground"
            title={t('contracts:downloadFile')}
          >
            <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      ) : null}
    </li>
  );
}

function GroupBlock({
  group,
  maxFiles,
}: {
  group: AttachmentGroup;
  maxFiles?: number;
}) {
  const { t } = useTranslation();
  const files =
    maxFiles != null ? group.files.slice(0, maxFiles) : group.files;
  const hidden =
    maxFiles != null ? Math.max(0, group.files.length - maxFiles) : 0;

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold text-brand-ink/70">{group.label}</p>
      <ul className="space-y-1">
        {files.map((f) => (
          <FileRow key={f.id} file={f} />
        ))}
      </ul>
      {hidden > 0 ? (
        <p className="text-[10px] text-brand-ink/45">
          {t('contracts:moreFiles', { count: hidden })}
        </p>
      ) : null}
    </div>
  );
}

export function ContractAttachmentsCard({
  submission,
}: Props): React.ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const groups = useMemo(
    () =>
      buildAttachmentGroups(submission.attachments, submission.details, {
        msa: t('contracts:msaDocument'),
        signed: t('contracts:signedDocument'),
      }),
    [submission.attachments, submission.details, t],
  );

  const total = countAttachmentFiles(groups);
  const previewGroups = groups.slice(0, PREVIEW_GROUPS);
  const hasMore =
    groups.length > PREVIEW_GROUPS ||
    groups.some((g) => g.files.length > PREVIEW_FILES);

  return (
    <>
      <Card className="h-full border-brand-border shadow-md">
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1">
          <h2 className="text-sm font-semibold text-foreground">
            {t('contracts:tabAttachments')}
          </h2>
          <span className="text-[11px] font-medium text-brand-muted">
            {t('contracts:attachmentCount', { count: total })}
          </span>
        </div>

        <div className="space-y-2.5 px-3 pt-1 pb-2.5">
          {groups.length === 0 ? (
            <p className="text-sm text-brand-muted">
              {t('contracts:noAttachments')}
            </p>
          ) : (
            <>
              {previewGroups.map((g) => (
                <GroupBlock
                  key={g.key}
                  group={g}
                  maxFiles={PREVIEW_FILES}
                />
              ))}
              {hasMore ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full cursor-pointer"
                  onClick={() => setOpen(true)}
                >
                  {t('contracts:viewAllAttachments', { count: total })}
                </Button>
              ) : null}
            </>
          )}
        </div>
      </Card>

      <ContractSideDrawer
        open={open}
        onClose={() => setOpen(false)}
        title={t('contracts:tabAttachments')}
        description={t('contracts:attachmentCount', { count: total })}
        labelledBy="attachments-drawer-title"
      >
        <div className="space-y-4">
          {groups.map((g) => (
            <GroupBlock key={g.key} group={g} />
          ))}
        </div>
      </ContractSideDrawer>
    </>
  );
}
