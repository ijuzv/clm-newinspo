import { useEffect, useId, useState, type FormEvent } from 'react';
import { Button, Modal, useOverlayState } from '@heroui/react';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { changePassword } from '../lib/profile/api.js';
import { isStrongPassword } from '../lib/profile/password-policy.js';
import { useProfileStore } from '../lib/profile/store.js';
import { toastSuccess } from '../features/user-management/components/shared/toast-feedback.js';
import { umInputClass } from '../features/user-management/components/shared/um-styles.js';
import { cn } from '../features/form-builder/lib/utils.js';

type ChangePasswordModalProps = {
  open: boolean;
  onClose: () => void;
};

export function ChangePasswordModal({
  open,
  onClose,
}: ChangePasswordModalProps) {
  const { t } = useTranslation();
  const loadProfile = useProfileStore((s) => s.load);
  const fieldId = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (next) => {
      if (!next && !pending) onClose();
    },
  });

  useEffect(() => {
    if (!open) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setNewPasswordError('');
    setConfirmPasswordError('');
    setFormError('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
  }, [open]);

  function validateNewPassword(value: string): string {
    if (!value) return '';
    if (!isStrongPassword(value)) return t('settings:passwordComplexity');
    return '';
  }

  function validateConfirmPassword(confirm: string, nextNew: string): string {
    if (!confirm) return '';
    if (confirm !== nextNew) return t('settings:passwordMismatch');
    return '';
  }

  function onNewPasswordChange(value: string) {
    setNewPassword(value);
    setNewPasswordError(validateNewPassword(value));
    setConfirmPasswordError(validateConfirmPassword(confirmPassword, value));
    setFormError('');
  }

  function onConfirmPasswordChange(value: string) {
    setConfirmPassword(value);
    setConfirmPasswordError(validateConfirmPassword(value, newPassword));
    setFormError('');
  }

  function validate(): string | null {
    if (!currentPassword || !newPassword || !confirmPassword) {
      return t('settings:passwordRequired');
    }
    const nextNewError = validateNewPassword(newPassword);
    const nextConfirmError = validateConfirmPassword(
      confirmPassword,
      newPassword,
    );
    setNewPasswordError(nextNewError);
    setConfirmPasswordError(nextConfirmError);
    if (nextNewError || nextConfirmError) {
      return nextNewError || nextConfirmError;
    }
    if (newPassword === currentPassword) {
      return t('settings:passwordSameAsCurrent');
    }
    return null;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const nextError = validate();
    if (nextError) {
      setFormError(nextError);
      return;
    }
    setFormError('');
    setPending(true);
    try {
      await changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      await loadProfile({ force: true });
      toastSuccess(t('settings:passwordChanged'));
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : t('settings:passwordChangeFailed'),
      );
    } finally {
      setPending(false);
    }
  }

  const canSubmit =
    !!currentPassword &&
    !!newPassword &&
    !!confirmPassword &&
    !newPasswordError &&
    !confirmPasswordError &&
    isStrongPassword(newPassword) &&
    newPassword === confirmPassword &&
    newPassword !== currentPassword;

  if (!open) return null;

  return (
    <Modal state={state}>
      <Modal.Backdrop
        isDismissable={!pending}
        className="z-[1100] bg-black/50"
      >
        <Modal.Container className="z-[1100]">
          <Modal.Dialog className="relative flex w-full max-w-[26rem] flex-col overflow-hidden bg-clm-surface shadow-2xl">
            <Modal.Header className="shrink-0 border-b border-brand-border px-5 py-4">
              <Modal.Heading className="text-lg font-semibold text-brand-ink">
                {t('settings:changePassword')}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body className="px-5 py-5">
              <form
                id="change-password-form"
                className="flex w-full min-w-0 flex-col gap-4"
                onSubmit={(e) => void onSubmit(e)}
              >
                <PasswordField
                  id={`${fieldId}-current`}
                  label={t('settings:currentPassword')}
                  autoComplete="current-password"
                  value={currentPassword}
                  visible={showCurrent}
                  onToggleVisible={() => setShowCurrent((v) => !v)}
                  onChange={(value) => {
                    setCurrentPassword(value);
                    setFormError('');
                  }}
                />
                <PasswordField
                  id={`${fieldId}-new`}
                  label={t('settings:newPassword')}
                  hint={
                    newPasswordError ? undefined : t('settings:passwordHint')
                  }
                  error={newPasswordError}
                  autoComplete="new-password"
                  value={newPassword}
                  visible={showNew}
                  onToggleVisible={() => setShowNew((v) => !v)}
                  onChange={onNewPasswordChange}
                />
                <PasswordField
                  id={`${fieldId}-confirm`}
                  label={t('settings:confirmNewPassword')}
                  error={confirmPasswordError}
                  autoComplete="new-password"
                  value={confirmPassword}
                  visible={showConfirm}
                  onToggleVisible={() => setShowConfirm((v) => !v)}
                  onChange={onConfirmPasswordChange}
                />
                {formError ? (
                  <p className="text-sm text-danger" role="alert">
                    {formError}
                  </p>
                ) : null}
              </form>
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2 border-t border-brand-border px-5 py-3">
              <Button
                variant="ghost"
                isDisabled={pending}
                onPress={() => onClose()}
              >
                {t('common:cancel')}
              </Button>
              <Button
                type="submit"
                form="change-password-form"
                isPending={pending}
                isDisabled={!canSubmit}
              >
                {t('settings:updatePassword')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

function PasswordField({
  id,
  label,
  hint,
  error,
  autoComplete,
  value,
  visible,
  onToggleVisible,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  autoComplete: string;
  value: string;
  visible: boolean;
  onToggleVisible: () => void;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-sm font-medium leading-none text-brand-ink"
      >
        {label}
      </label>
      <div className="relative w-full min-w-0">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
          className={cn(
            umInputClass,
            'h-10 pe-10',
            '[-webkit-autofill]:shadow-[inset_0_0_0_1000px_var(--clm-surface,white)]',
            error && 'border-danger focus:border-danger',
          )}
        />
        <button
          type="button"
          className="absolute end-1.5 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-brand-ink/45 hover:text-brand-ink"
          aria-label={
            visible ? t('auth:hidePassword') : t('auth:showPassword')
          }
          aria-pressed={visible}
          onClick={onToggleVisible}
        >
          {visible ? (
            <EyeSlashIcon className="size-4" aria-hidden />
          ) : (
            <EyeIcon className="size-4" aria-hidden />
          )}
        </button>
      </div>
      {error ? (
        <p
          id={`${id}-error`}
          className="text-xs leading-snug text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-snug text-brand-ink/55">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
