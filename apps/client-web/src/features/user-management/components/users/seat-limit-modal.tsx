import { useTranslation } from '@clm/language';
import { CapacityLimitModal } from '../../../../components/capacity-limit-modal.js';

export type SeatLimitVariant = 'add' | 'import' | 'importOverflow';

type Props = {
  open: boolean;
  onClose: () => void;
  variant: SeatLimitVariant;
  /** Used for importOverflow copy. */
  available?: number;
  needed?: number;
  /** Extra primary action label override (e.g. Cancel Import). */
  cancelLabel?: string;
};

/** User seat quota reached — Support notifies admins with type SEAT. */
export function SeatLimitModal({
  open,
  onClose,
  variant,
  available = 0,
  needed = 0,
  cancelLabel,
}: Props) {
  const { t } = useTranslation();

  const title =
    variant === 'importOverflow'
      ? t('userManagement:seatLimit.exceededTitle')
      : t('userManagement:seatLimit.reachedTitle');

  const body =
    variant === 'add'
      ? t('userManagement:seatLimit.addBody')
      : variant === 'import'
        ? t('userManagement:seatLimit.importBody')
        : t('userManagement:seatLimit.importOverflowBody', {
            available,
            needed,
          });

  const closeLabel =
    cancelLabel ??
    (variant === 'importOverflow'
      ? t('userManagement:seatLimit.cancelImport')
      : t('common:close'));

  return (
    <CapacityLimitModal
      open={open}
      onClose={onClose}
      notifyType="SEAT"
      title={title}
      body={body}
      closeLabel={closeLabel}
      supportLabel={t('userManagement:seatLimit.contactSupport')}
    />
  );
}
