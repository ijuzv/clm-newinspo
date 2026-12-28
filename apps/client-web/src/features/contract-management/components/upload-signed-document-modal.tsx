import { useState } from 'react';
import { Modal } from '@heroui/react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import {
  FileUploadField,
  type FileRef,
} from '../../../components/FileUploadField.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import { formSubmissionKeys } from '../../form-builder/api/queries.js';
import { formDetailApi } from '../api/form-detail-api.js';
import { formDetailKeys } from '../use-form-submission.js';

type Props = {
  open: boolean;
  submissionId: string;
  onClose: () => void;
};

function parseApiError(err: unknown): string {
  if (!(err instanceof Error)) return 'Request failed';
  try {
    const parsed = JSON.parse(err.message) as { message?: string };
    if (parsed?.message) return parsed.message;
  } catch {
    /* raw text */
  }
  return err.message || 'Request failed';
}

export function UploadSignedDocumentModal({
  open,
  submissionId,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<FileRef[]>([]);
  const [submitting, setSubmitting] = useState(false);

  function handleClose() {
    if (submitting) return;
    setFiles([]);
    onClose();
  }

  async function handleSubmit() {
    const file = files[0];
    if (!file?.path || submitting) return;
    setSubmitting(true);
    try {
      await formDetailApi.confirmSignedDocument(submissionId, {
        fileKey: file.path,
        originalFileName: file.name,
        contentType: file.type || 'application/pdf',
        sizeBytes: file.size,
      });
      // Detail only after confirm succeeds — keeps MSA upload/download flags in sync.
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: formDetailKeys.all,
          refetchType: 'all',
        }),
        queryClient.invalidateQueries({
          queryKey: formSubmissionKeys.all,
          refetchType: 'all',
        }),
      ]);
      toastSuccess(t('contracts:uploadContractSuccess'));
      setFiles([]);
      onClose();
    } catch (err) {
      toastError(
        parseApiError(err) || t('contracts:uploadContractFailed'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) return null;

  return (
    <Modal isOpen onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <Modal.Backdrop isDismissable={!submitting}>
        <Modal.Container size="md" className="mx-3 w-full sm:mx-auto">
          <Modal.Dialog className="flex max-h-[90vh] flex-col overflow-hidden bg-clm-surface">
            <Modal.Header className="sticky top-0 z-10 bg-clm-surface">
              <Modal.Heading>{t('contracts:uploadContract')}</Modal.Heading>
            </Modal.Header>

            <Modal.Body className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-clm-surface">
              <p className="text-sm text-brand-muted">
                {t('contracts:uploadContractHint')}
              </p>
              <FileUploadField
                value={files}
                onChange={setFiles}
                fieldId="signed-contract"
                folder="Signed"
                pdfOnly
                multiple={false}
                disabled={submitting}
              />
            </Modal.Body>

            <Modal.Footer className="sticky bottom-0 z-10 bg-clm-surface">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={handleClose}
              >
                {t('contracts:actionModal.cancel')}
              </Button>
              <Button
                type="button"
                disabled={submitting || !files[0]?.path}
                onClick={() => void handleSubmit()}
              >
                {submitting
                  ? t('common:saving', { defaultValue: 'Saving…' })
                  : t('contracts:actionModal.submit')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
