import { useState } from 'react';
import { ArrowDownTrayIcon, DocumentIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { downloadFromUrl } from '../../contract-management/lib/download-from-url.js';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { toastError } from '../../user-management/components/shared/toast-feedback.js';
import type { OrganisationNda, VendorDetail } from '../api/types.js';
import { VendorSignNdaModal } from './vendor-sign-nda-modal.js';

const statusTone = {
  review:
    'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100',
  rejected:
    'border-red-200 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100',
  verified:
    'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100',
} as const;

/** Organisation NDA for a vendor. Shown only when that document exists. */
export function VendorNdaDocument({
  vendor,
  nda,
}: {
  vendor: VendorDetail;
  nda: OrganisationNda;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const name = nda.originalFileName ?? t('vendors:nda.documentFallback');
  const approved = vendor.verified === 'Approved';
  const rejected = vendor.verified === 'Rejected';
  const underReview = Boolean(vendor.fileAttachmentId) && !approved && !rejected;
  const templateAt = Date.parse(nda.createdAt);
  const signedAt = vendor.ndaUploadedAt ? Date.parse(vendor.ndaUploadedAt) : NaN;
  const templateIsNewer =
    Boolean(vendor.fileAttachmentId) &&
    Number.isFinite(templateAt) &&
    Number.isFinite(signedAt) &&
    templateAt > signedAt;
  const showSignUpload = !vendor.fileAttachmentId || templateIsNewer;

  async function onDownload() {
    if (!nda.downloadUrl) return;
    try {
      await downloadFromUrl(nda.downloadUrl, name);
    } catch {
      toastError(t('vendors:nda.errors.downloadFailed'));
    }
  }

  return (
    <>
      <Card className="flex h-full w-full flex-col border-brand-border shadow-md">
        <div className="flex h-full flex-col gap-3 px-3 py-3 sm:px-4">
          <h2 className="text-sm font-semibold text-brand-ink/55">
            {t('vendors:nda.documentTitle')}
          </h2>
          <p className="text-sm leading-snug text-brand-muted">
            {t('vendors:nda.vendorIntro')}
          </p>
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2.5 py-2">
            <DocumentIcon className="h-5 w-5 shrink-0 text-brand-ink/45" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
              {name}
            </span>
            {nda.downloadUrl ? (
              <button
                type="button"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-brand-muted hover:bg-brand-hover hover:text-foreground"
                title={t('vendors:nda.download')}
                aria-label={t('vendors:nda.download')}
                onClick={() => void onDownload()}
              >
                <ArrowDownTrayIcon className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
          </div>
          {underReview ? (
            <StatusNote
              tone={statusTone.review}
              title={t('vendors:nda.underReviewTitle')}
              message={t('vendors:nda.underReviewMessage')}
            />
          ) : null}
          {rejected ? (
            <StatusNote
              tone={statusTone.rejected}
              title={t('vendors:nda.rejectedTitle')}
              message={t('vendors:nda.rejectedMessage')}
              reason={vendor.rejectComments}
              reasonLabel={t('vendors:nda.rejectionReason')}
            />
          ) : null}
          {approved ? (
            <StatusNote
              tone={statusTone.verified}
              title={t('vendors:nda.verifiedTitle')}
              message={t('vendors:nda.verifiedMessage')}
            />
          ) : null}
          {showSignUpload ? (
            <Button
              type="button"
              size="sm"
              className="mt-auto w-full"
              onClick={() => setOpen(true)}
            >
              {t('vendors:nda.signUpload')}
            </Button>
          ) : null}
        </div>
      </Card>
      {showSignUpload ? (
        <VendorSignNdaModal
          vendorId={vendor.id}
          open={open}
          onOpenChange={setOpen}
        />
      ) : null}
    </>
  );
}

function StatusNote({
  tone,
  title,
  message,
  reason,
  reasonLabel,
}: {
  tone: string;
  title: string;
  message: string;
  reason?: string | null;
  reasonLabel?: string;
}) {
  return (
    <div className={`rounded-lg border px-3 py-2 text-sm leading-snug ${tone}`} role="status">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{message}</p>
      {reason?.trim() ? (
        <p className="mt-2 rounded-md bg-black/5 px-2 py-1.5 font-medium dark:bg-white/10">
          <span className="block text-xs font-semibold">{reasonLabel}</span>
          {reason}
        </p>
      ) : null}
    </div>
  );
}
