import { useState } from 'react';
import { ArrowDownTrayIcon, DocumentIcon, EyeIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { downloadFromUrl } from '../../contract-management/lib/download-from-url.js';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { toastError, toastSuccess } from '../../user-management/components/shared/toast-feedback.js';
import { useRejectVendorNda, useVendorNda, useVerifyVendorNda } from '../api/queries.js';
import { RejectNdaDialog } from './verify-nda-modal.js';

/** Admin review of a vendor's signed NDA. Same gate as the old header button. */
export function VendorNdaReview({ vendorId }: { vendorId: string }) {
  const { t } = useTranslation();
  const { data: nda, isLoading, isError } = useVendorNda(vendorId, true);
  const verify = useVerifyVendorNda(vendorId);
  const reject = useRejectVendorNda(vendorId);
  const [rejectOpen, setRejectOpen] = useState(false);
  const busy = verify.isPending || reject.isPending;
  const name = nda?.originalFileName ?? t('vendors:nda.documentFallback');

  async function onVerify() {
    if (!nda) return;
    try {
      await verify.mutateAsync();
      toastSuccess(t('vendors:nda.toastVerified'));
    } catch (err) {
      toastError(
        err instanceof Error ? err.message : t('vendors:nda.errors.verifyFailed'),
      );
    }
  }

  async function onReject(reason: string) {
    try {
      await reject.mutateAsync(reason);
      toastSuccess(t('vendors:nda.toastRejected'));
      setRejectOpen(false);
    } catch (err) {
      toastError(
        err instanceof Error ? err.message : t('vendors:nda.errors.rejectFailed'),
      );
    }
  }

  async function onDownload() {
    if (!nda?.downloadUrl) return;
    try {
      await downloadFromUrl(nda.downloadUrl, name);
    } catch {
      toastError(t('vendors:nda.errors.downloadFailed'));
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-2 lg:grid-cols-[minmax(0,1.7fr)_minmax(16rem,0.9fr)]">
        <Card className="flex h-full flex-col border-brand-border shadow-md">
          <div className="flex h-full flex-col gap-3 px-3 py-3 sm:px-4">
            <h2 className="text-sm font-semibold text-brand-ink/55">
              {t('vendors:nda.documentTitle')}
            </h2>
            {isLoading ? (
              <p className="text-sm text-brand-muted">{t('common:loading')}</p>
            ) : null}
            {isError ? (
              <p className="text-sm text-danger">{t('vendors:nda.errors.loadFailed')}</p>
            ) : null}
            {!isLoading && !isError && !nda ? (
              <p className="rounded-lg border border-dashed border-brand-border px-3 py-4 text-center text-sm text-brand-muted">
                {t('vendors:nda.empty')}
              </p>
            ) : null}
            {nda ? (
              <div className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2.5 py-2">
                <DocumentIcon className="h-5 w-5 shrink-0 text-brand-ink/45" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                  {name}
                </span>
                {nda.previewUrl ? (
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-brand-muted hover:bg-brand-hover hover:text-foreground"
                    title={t('vendors:nda.preview')}
                    aria-label={t('vendors:nda.preview')}
                    onClick={() =>
                      window.open(nda.previewUrl!, '_blank', 'noopener,noreferrer')
                    }
                  >
                    <EyeIcon className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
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
            ) : null}
          </div>
        </Card>

        <Card className="flex h-full flex-col border-brand-border shadow-md">
          <div className="flex h-full flex-col gap-4 px-3 py-3 sm:px-4">
            <h2 className="text-sm font-semibold text-brand-ink/55">
              {t('vendors:nda.verificationTitle')}
            </h2>
            <p className="text-sm leading-snug text-brand-muted">
              {t('vendors:nda.verifyDescription')}
            </p>
            <div className="mt-auto flex items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="dark:bg-red-500 dark:text-white dark:hover:bg-red-400"
                disabled={!nda || busy}
                onClick={() => setRejectOpen(true)}
              >
                {t('vendors:nda.reject')}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!nda || busy}
                onClick={() => void onVerify()}
              >
                {t('vendors:nda.verify')}
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <RejectNdaDialog
        open={rejectOpen}
        pending={reject.isPending}
        onOpenChange={setRejectOpen}
        onConfirm={(reason) => void onReject(reason)}
      />
    </>
  );
}
