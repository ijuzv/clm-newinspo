import type { ReactNode } from 'react';
import { Modal, useOverlayState } from '@heroui/react';
import { Button } from './button.js';

export type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmTone?: 'primary' | 'danger' | 'success';
  confirming?: boolean;
  confirmDisabled?: boolean;
  /** Soft/hard block: cancel only. */
  hideConfirm?: boolean;
  onConfirm?: () => void;
  /** Hide footer actions (custom body handles submit). */
  hideFooter?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'cover' | 'full';
  /** HeroUI modal placement. Default keeps library behavior. */
  placement?: 'auto' | 'top' | 'center' | 'bottom';
  /** Extra class on the dialog panel (e.g. near-fullscreen preview). */
  dialogClassName?: string;
};

/**
 * Controlled dialog. Parent `open` stays in sync when dismissed via backdrop/Esc
 * so CTAs can open it again (fixes one-shot reopen bug).
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmTone = 'primary',
  confirming,
  confirmDisabled,
  hideConfirm,
  onConfirm,
  hideFooter,
  size = 'md',
  placement,
  dialogClassName,
}: DialogProps) {
  const state = useOverlayState({
    isOpen: open,
    onOpenChange,
  });

  if (!open && !state.isOpen) return null;

  return (
    <Modal state={state}>
      <Modal.Backdrop isDismissable={!confirming}>
        <Modal.Container size={size} placement={placement}>
          <Modal.Dialog
            className={['ui-dialog', dialogClassName].filter(Boolean).join(' ')}
          >
            <Modal.Header>
              <Modal.Heading>{title}</Modal.Heading>
              {description ? (
                <p className="ui-dialog-desc">{description}</p>
              ) : null}
            </Modal.Header>
            {children ? <Modal.Body>{children}</Modal.Body> : null}
            {!hideFooter ? (
              <Modal.Footer>
                <Button
                  variant="secondary"
                  isDisabled={confirming}
                  onPress={() => onOpenChange(false)}
                >
                  {cancelLabel}
                </Button>
                {!hideConfirm ? (
                  <Button
                    variant={confirmTone === 'danger' ? 'danger' : 'primary'}
                    tone={confirmTone === 'success' ? 'success' : 'default'}
                    isDisabled={confirmDisabled || confirming}
                    isPending={confirming}
                    onPress={() => onConfirm?.()}
                  >
                    {confirmLabel}
                  </Button>
                ) : null}
              </Modal.Footer>
            ) : null}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
