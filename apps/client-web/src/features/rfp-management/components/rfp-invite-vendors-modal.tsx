import { useEffect, useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../form-builder/ui/alert-dialog.js';
import { Button } from '../../form-builder/ui/button.js';
import { Input } from '../../form-builder/ui/input.js';
import { Label } from '../../form-builder/ui/label.js';

const INVITE_RFP_VENDORS_TYPE = {
  CONTINUE: 'continue',
  EXTEND_AND_INVITE: 'extend_and_invite',
} as const;

type InviteRfpVendorsType = (typeof INVITE_RFP_VENDORS_TYPE)[keyof typeof INVITE_RFP_VENDORS_TYPE];

export function RfpInviteVendorsModal({
  open,
  onClose,
  onDone,
  minDeadline,
  initialDeadline,
  isInviteVendorWarning,
  inviteVendorWarningMessage,
  isBeforeSubmissionStart,
}: {
  open: boolean;
  onClose: () => void;
  /** Called after Proceed or after Submit with an optional new deadline. */
  onDone: (type: InviteRfpVendorsType, extendedDeadline: string | null) => void;
  minDeadline: string;
  initialDeadline: string;
  isInviteVendorWarning?: boolean;
  inviteVendorWarningMessage?: string | null;
  isBeforeSubmissionStart?: boolean;
}) {
  const { t } = useTranslation();
  const [extendMode, setExtendMode] = useState(false);
  const [deadline, setDeadline] = useState(initialDeadline);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setExtendMode(false);
      setError(null);
      return;
    }
    setDeadline(initialDeadline || minDeadline);
    setExtendMode(false);
    setError(null);
  }, [open, initialDeadline, minDeadline]);

  function submitExtend(): void {
    if (!deadline || deadline < minDeadline) {
      setError(t('rfp:actions.extendDeadlineHint'));
      return;
    }
    setError(null);
    onDone(INVITE_RFP_VENDORS_TYPE.EXTEND_AND_INVITE, deadline);
  }

  function handleProceed(): void {
    onDone(INVITE_RFP_VENDORS_TYPE.CONTINUE, null);
  }

  const showWarning = isInviteVendorWarning === true && inviteVendorWarningMessage != null;
  const showExtendButton = isInviteVendorWarning === true && inviteVendorWarningMessage != null;

  return (
    <AlertDialog open={open} onOpenChange={onClose}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('rfp:actions.inviteVendors', {
              defaultValue: 'Invite Vendors',
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isBeforeSubmissionStart
              ? t('rfp:actions.inviteVendorsBodyBeforeDate')
              : t('rfp:actions.inviteVendorsBodyReachedDate')}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {showWarning && inviteVendorWarningMessage ? (
          <div
            className="rounded-lg border border-brand-border border-l-4 border-amber-400 bg-amber-100 px-3 py-2 text-sm leading-snug text-amber-950 shadow-sm dark:bg-amber-950 dark:text-amber-100 dark:border-amber-600"
            role="alert"
          >
            {inviteVendorWarningMessage}
          </div>
        ) : null}

        {extendMode ? (
          <div className="space-y-1.5">
            <Label htmlFor="invite-extend-deadline">
              {t('rfp:actions.extendSubmissionDate', {
                defaultValue: 'Extend Submission Date',
              })}
            </Label>
            <Input
              id="invite-extend-deadline"
              type="date"
              className="w-full"
              min={minDeadline}
              value={deadline}
              onChange={(e) => {
                setDeadline(e.target.value);
                setError(null);
              }}
            />
            <p className="text-xs text-brand-muted dark:text-brand-ink/45">
              {t('rfp:actions.inviteVendorsMinDate', {
                defaultValue: 'Starts from {{date}}',
                date: minDeadline,
              })}
            </p>
            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : null}
          </div>
        ) : null}

        <AlertDialogFooter className="flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            size="sm"
            variant="secondary"
            className="w-full sm:w-auto"
            onClick={onClose}
          >
            {t('rfp:sim.actions.cancel', { defaultValue: 'Cancel' })}
          </Button>
          {extendMode ? (
            <Button
              size="sm"
              variant="success"
              className="w-full sm:w-auto"
              onClick={submitExtend}
            >
              {t('rfp:actions.inviteVendorsSubmit', {
                defaultValue: 'Submit',
              })}
            </Button>
          ) : (
            <>
              {showExtendButton ? (
                <Button
                  size="sm"
                  variant="warning"
                  className="w-full sm:w-auto"
                  onClick={() => setExtendMode(true)}
                >
                  {t('rfp:actions.inviteVendorsExtend', {
                    defaultValue: 'Extend deadline',
                  })}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="success"
                className="w-full sm:w-auto"
                onClick={handleProceed}
              >
                {t('rfp:actions.inviteVendorsProceed', {
                  defaultValue: 'Proceed',
                })}
              </Button>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
