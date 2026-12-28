import { useEffect, useState } from 'react';
import { Button, Modal, useOverlayState } from '@heroui/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import {
  FileUploadField,
  PDF_DOC_ACCEPT,
  type FileRef,
} from '../../../components/FileUploadField.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import { vendorKeys, useUploadVendorNda } from '../api/queries.js';

export function VendorSignNdaModal({
  vendorId,
  open,
  onOpenChange,
}: {
  vendorId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const upload = useUploadVendorNda();
  const [pending, setPending] = useState<FileRef[]>([]);
  const pendingFile = pending[0] ?? null;
  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (next) => {
      if (!next && !upload.isPending) onOpenChange(false);
    },
  });

  useEffect(() => {
    if (open) setPending([]);
  }, [open]);

  async function onUpload() {
    if (!pendingFile?.path) return;
    try {
      await upload.mutateAsync({
        fileKey: pendingFile.path,
        originalFileName: pendingFile.name,
        fileType: pendingFile.type,
        sizeInBytes: pendingFile.size,
      });
      await qc.invalidateQueries({ queryKey: vendorKeys.detail(vendorId) });
      await qc.invalidateQueries({ queryKey: vendorKeys.all });
      setPending([]);
      toastSuccess(t('vendors:nda.toastUploaded'));
      onOpenChange(false);
    } catch (err) {
      toastError(
        err instanceof Error ? err.message : t('vendors:nda.errors.uploadFailed'),
      );
    }
  }

  if (!open) return null;

  return (
    <Modal state={state}>
      <Modal.Backdrop
        isDismissable={!upload.isPending}
        className="z-[1100] bg-black/50"
      >
        <Modal.Container
          placement="center"
          className="z-[1100] mx-3 w-full max-w-lg sm:mx-auto"
        >
          <Modal.Dialog className="relative flex h-auto w-full flex-col overflow-visible rounded-2xl border border-brand-border bg-clm-surface shadow-2xl">
            <Modal.Header className="shrink-0 border-b border-brand-border px-4 py-3 sm:px-5">
              <div className="flex w-full items-center justify-between gap-3">
                <Modal.Heading className="min-w-0 text-start text-base font-semibold text-foreground sm:text-lg">
                  {t('vendors:nda.signUploadTitle')}
                </Modal.Heading>
                <Button
                  type="button"
                  variant="ghost"
                  isIconOnly
                  className="h-8 w-8 shrink-0"
                  isDisabled={upload.isPending}
                  aria-label={t('common:close')}
                  onPress={() => onOpenChange(false)}
                >
                  <XMarkIcon className="h-5 w-5" aria-hidden />
                </Button>
              </div>
            </Modal.Header>
            <Modal.Body className="overflow-visible px-4 py-4 sm:px-5">
              <FileUploadField
                fieldId="vendor-nda"
                folder="VendorNDA"
                value={pending}
                onChange={setPending}
                accept={PDF_DOC_ACCEPT}
                multiple={false}
                maxFiles={1}
                disabled={upload.isPending}
              />
            </Modal.Body>
            <Modal.Footer className="flex shrink-0 flex-row items-center justify-between gap-2 border-t border-brand-border px-4 py-3 sm:px-5">
              <Button
                variant="outline"
                isDisabled={upload.isPending}
                onPress={() => onOpenChange(false)}
              >
                {t('common:cancel')}
              </Button>
              <Button
                isDisabled={!pendingFile || upload.isPending}
                isPending={upload.isPending}
                onPress={() => void onUpload()}
              >
                {t('vendors:actions.upload')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
