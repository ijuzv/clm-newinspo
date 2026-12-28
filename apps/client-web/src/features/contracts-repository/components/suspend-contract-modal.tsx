import { useEffect, useState, type ReactElement } from 'react';
import { Modal } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';

type Props = {
  open: boolean;
  submitting: boolean;
  isValidComment: (value: string) => boolean;
  onClose: () => void;
  onSubmit: (comments: string) => void;
};

export function SuspendContractModal({
  open,
  submitting,
  isValidComment,
  onClose,
  onSubmit,
}: Props): ReactElement | null {
  const { t } = useTranslation();
  const [comments, setComments] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setComments('');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  function handleClose() {
    if (submitting) return;
    setComments('');
    setError('');
    onClose();
  }

  function handleSubmit() {
    if (!isValidComment(comments)) {
      setError(
        t('contractRepository:suspendCommentsInvalid', {
          defaultValue:
            'Enter a short sentence with at least two words.',
        }),
      );
      return;
    }
    onSubmit(comments.trim());
  }

  return (
    <Modal isOpen onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <Modal.Backdrop isDismissable={!submitting}>
        <Modal.Container size="md" className="mx-3 w-full sm:mx-auto">
          <Modal.Dialog className="flex max-h-[90vh] flex-col overflow-hidden bg-clm-surface">
            <Modal.Header className="sticky top-0 z-10 bg-clm-surface">
              <Modal.Heading>
                {t('contractRepository:suspendModalTitle', {
                  defaultValue: 'Suspend Contract',
                })}
              </Modal.Heading>
            </Modal.Header>

            <Modal.Body className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-clm-surface">
              <p className="text-sm text-brand-muted">
                {t('contractRepository:suspendModalHint', {
                  defaultValue:
                    'Provide a reason for suspending this contract.',
                })}
              </p>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">
                  {t('contractRepository:suspendComments', {
                    defaultValue: 'Reason',
                  })}{' '}
                  *
                </span>
                <textarea
                  value={comments}
                  onChange={(event) => {
                    setComments(event.target.value);
                    setError('');
                  }}
                  placeholder={t(
                    'contractRepository:suspendCommentsPlaceholder',
                    {
                      defaultValue: 'Enter the reason for suspension.',
                    },
                  )}
                  rows={4}
                  disabled={submitting}
                  aria-invalid={Boolean(error)}
                  className={umTextareaClass}
                />
                {error ? (
                  <span className="text-sm text-danger">{error}</span>
                ) : null}
              </label>
            </Modal.Body>

            <Modal.Footer className="sticky bottom-0 z-10 bg-clm-surface">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={handleClose}
              >
                {t('common:cancel', { defaultValue: 'Cancel' })}
              </Button>
              <Button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
              >
                {submitting
                  ? t('common:saving', { defaultValue: 'Saving…' })
                  : t('contractRepository:suspendConfirm', {
                      defaultValue: 'Suspend',
                    })}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
