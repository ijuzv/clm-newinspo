import { useEffect, useState } from 'react';
import { Button, Modal, useOverlayState } from '@heroui/react';
import {
  ArrowDownTrayIcon,
  DocumentIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import {
  FileUploadField,
  PDF_DOC_ACCEPT,
  type FileRef,
} from '../../../components/FileUploadField.js';
import { downloadFromUrl } from '../../contract-management/lib/download-from-url.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import {
  useOrganisationNda,
  useUploadOrganisationNda,
  useUploadVendorNda,
} from '../api/queries.js';

export type NdaModalMode = 'tenant-upload' | 'vendor-download' | 'vendor-upload';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode?: NdaModalMode;
  /** Fired after vendor successfully downloads the org NDA. */
  onVendorDownloaded?: () => void;
};

export function UploadNdaModal({
  open,
  onOpenChange,
  mode = 'tenant-upload',
  onVendorDownloaded,
}: Props) {
  const { t } = useTranslation();
  const loadOrgNda = mode !== 'vendor-upload';
  const { data: saved, isLoading, isError, refetch } = useOrganisationNda(
    open && loadOrgNda,
  );
  const uploadOrg = useUploadOrganisationNda();
  const uploadVendor = useUploadVendorNda();
  const uploading =
    mode === 'vendor-upload' ? uploadVendor.isPending : uploadOrg.isPending;
  const [pending, setPending] = useState<FileRef[]>([]);
  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (next) => {
      if (!next && !uploading) onOpenChange(false);
    },
  });

  useEffect(() => {
    if (open) setPending([]);
  }, [open, mode]);

  const pendingFile = pending[0] ?? null;
  const isViewOnly = mode === 'vendor-download';
  const showUploadField = mode !== 'vendor-download';
  // Tenant replace: the saved row stays on the stored file until upload succeeds.
  // The file picker already shows the new file, so this row never follows it.
  const displayName =
    isViewOnly || mode === 'tenant-upload'
      ? (saved?.originalFileName ?? null)
      : null;
  const hasSavedDoc = Boolean(saved && (isViewOnly || mode === 'tenant-upload'));
  const hasDocument = Boolean(displayName);

  const title =
    mode === 'vendor-download'
      ? t('vendors:nda.downloadTitle')
      : mode === 'vendor-upload'
        ? t('vendors:nda.uploadTitle')
        : t('vendors:nda.title');

  async function onUpload() {
    if (!pendingFile?.path) return;
    try {
      const body = {
        fileKey: pendingFile.path,
        originalFileName: pendingFile.name,
        fileType: pendingFile.type,
        sizeInBytes: pendingFile.size,
      };
      if (mode === 'vendor-upload') {
        await uploadVendor.mutateAsync(body);
      } else {
        await uploadOrg.mutateAsync(body);
        await refetch();
      }
      setPending([]);
      toastSuccess(t('vendors:nda.toastUploaded'));
      onOpenChange(false);
    } catch (err) {
      toastError(
        err instanceof Error ? err.message : t('vendors:nda.errors.uploadFailed'),
      );
    }
  }

  async function handleDownload() {
    if (!saved?.downloadUrl) return;
    try {
      await downloadFromUrl(
        saved.downloadUrl,
        saved.originalFileName ?? 'NDA',
      );
      onVendorDownloaded?.();
    } catch {
      toastError(t('vendors:nda.errors.downloadFailed'));
    }
  }

  if (!open) return null;

  return (
    <Modal state={state}>
      <Modal.Backdrop
        isDismissable={!uploading}
        className="z-[1100] bg-black/50"
      >
        <Modal.Container
          placement="center"
          className="z-[1100] mx-3 w-full max-w-lg sm:mx-auto"
        >
          <Modal.Dialog className="relative flex h-auto w-full flex-col overflow-visible rounded-2xl border border-brand-border bg-clm-surface shadow-2xl">
            <Modal.Header className="shrink-0 border-b border-brand-border px-4 py-3 sm:px-5">
              <Modal.Heading className="text-start text-base font-semibold text-foreground sm:text-lg">
                {title}
              </Modal.Heading>
            </Modal.Header>

            <Modal.Body className="space-y-4 overflow-visible px-4 py-4 sm:px-5">
              {showUploadField ? (
                <FileUploadField
                  fieldId={
                    mode === 'vendor-upload' ? 'vendor-nda' : 'organisation-nda'
                  }
                  folder={
                    mode === 'vendor-upload' ? 'VendorNDA' : 'OrganisationNDA'
                  }
                  value={pending}
                  onChange={setPending}
                  accept={PDF_DOC_ACCEPT}
                  multiple={false}
                  maxFiles={1}
                  disabled={uploading}
                />
              ) : null}

              {loadOrgNda && isError ? (
                <p className="text-sm text-danger">
                  {t('vendors:nda.errors.loadFailed')}
                </p>
              ) : null}

              {loadOrgNda && isLoading ? (
                <p className="text-sm text-brand-muted">{t('common:loading')}</p>
              ) : null}

              {isViewOnly && !isLoading && !isError && !saved ? (
                <p className="rounded-lg border border-dashed border-brand-border px-3 py-4 text-center text-sm text-brand-muted">
                  {t('vendors:nda.empty')}
                </p>
              ) : null}

              {hasDocument && !isLoading ? (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink/55">
                    {t('vendors:nda.uploaded')}
                  </p>
                  <div className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2.5 py-2">
                    <DocumentIcon
                      className="h-4 w-4 shrink-0 text-brand-ink/45"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                      {displayName}
                    </span>
                    {hasSavedDoc && saved?.previewUrl ? (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <a
                          href={saved.previewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-brand-muted hover:bg-brand-hover hover:text-foreground"
                          title={t('vendors:nda.preview')}
                          aria-label={t('vendors:nda.preview')}
                        >
                          <EyeIcon className="h-4 w-4" aria-hidden />
                        </a>
                        {saved.downloadUrl ? (
                          <button
                            type="button"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-brand-muted hover:bg-brand-hover hover:text-foreground"
                            title={t('vendors:nda.download')}
                            aria-label={t('vendors:nda.download')}
                            onClick={() => void handleDownload()}
                          >
                            <ArrowDownTrayIcon className="h-4 w-4" aria-hidden />
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </Modal.Body>

            <Modal.Footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-brand-border px-4 py-3 sm:flex-row sm:justify-end sm:gap-2.5 sm:px-5">
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                isDisabled={uploading}
                onPress={() => onOpenChange(false)}
              >
                {isViewOnly ? t('common:close') : t('common:cancel')}
              </Button>
              {showUploadField ? (
                <Button
                  className="w-full sm:w-auto"
                  isDisabled={!pendingFile || uploading}
                  isPending={uploading}
                  onPress={() => void onUpload()}
                >
                  {t('vendors:actions.upload')}
                </Button>
              ) : null}
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
