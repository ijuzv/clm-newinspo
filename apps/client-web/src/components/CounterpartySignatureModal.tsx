import { useMemo, useState } from 'react';
import { Modal } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { Button } from '../features/form-builder/ui/button.js';
import { RadioGroup, RadioGroupItem } from '../features/form-builder/ui/radio-group.js';
import { fieldChromeClass } from '../lib/field-styles.js';

export type SignatureFormat = 'manual' | 'digital';

export type CounterpartySignatureValues =
  | { signRequired: false }
  | { signRequired: true; signatureFormat: 'manual' }
  | {
      signRequired: true;
      signatureFormat: 'digital';
      primaryName: string;
      primaryEmail: string;
      secondaryName?: string;
      secondaryEmail?: string;
    };

export interface CounterpartySignatureModalProps {
  open: boolean;
  submitting?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (values: CounterpartySignatureValues) => void;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

const inputClassName =
  `h-10 w-full rounded-lg border border-brand-border bg-clm-surface px-3 text-sm text-foreground outline-none ${fieldChromeClass}`;

export function CounterpartySignatureModal({
  open,
  submitting,
  onOpenChange,
  onConfirm,
}: CounterpartySignatureModalProps) {
  const { t } = useTranslation();
  const [signRequired, setSignRequired] = useState<'yes' | 'no' | ''>('');
  const [signatureFormat, setSignatureFormat] = useState<SignatureFormat | ''>(
    '',
  );
  const [primaryName, setPrimaryName] = useState('');
  const [primaryEmail, setPrimaryEmail] = useState('');
  const [secondaryName, setSecondaryName] = useState('');
  const [secondaryEmail, setSecondaryEmail] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const requiredMsg = t('contracts:fieldRequired');
  const invalidEmailMsg = t('contracts:invalidEmail');

  const secondaryEmailOk =
    !secondaryEmail.trim() || isValidEmail(secondaryEmail);

  const digitalValid = useMemo(() => {
    return (
      primaryName.trim().length > 0 &&
      isValidEmail(primaryEmail) &&
      secondaryEmailOk
    );
  }, [primaryName, primaryEmail, secondaryEmailOk]);

  const canSubmit =
    signRequired === 'no' ||
    (signRequired === 'yes' && signatureFormat === 'manual') ||
    (signRequired === 'yes' && signatureFormat === 'digital' && digitalValid);

  function clearContacts() {
    setPrimaryName('');
    setPrimaryEmail('');
    setSecondaryName('');
    setSecondaryEmail('');
  }

  function reset() {
    setSignRequired('');
    setSignatureFormat('');
    clearContacts();
    setShowErrors(false);
  }

  function handleOpenChange(next: boolean) {
    onOpenChange(next);
    if (next) {
      reset();
    } else {
      // Reset after close animation so the modal doesn't hitch mid-transition.
      window.setTimeout(reset, 200);
    }
  }

  function onSignRequiredChange(value: string) {
    setSignRequired(value as 'yes' | 'no');
    setSignatureFormat('');
    clearContacts();
  }

  function onFormatChange(value: string) {
    setSignatureFormat(value as SignatureFormat);
    if (value === 'manual') clearContacts();
  }

  function handleConfirm() {
    setShowErrors(true);
    if (!canSubmit || submitting) return;

    if (signRequired === 'no') {
      onConfirm({ signRequired: false });
      return;
    }

    if (signatureFormat === 'manual') {
      onConfirm({ signRequired: true, signatureFormat: 'manual' });
      return;
    }

    onConfirm({
      signRequired: true,
      signatureFormat: 'digital',
      primaryName: primaryName.trim(),
      primaryEmail: primaryEmail.trim(),
      ...(secondaryName.trim() ? { secondaryName: secondaryName.trim() } : {}),
      ...(secondaryEmail.trim()
        ? { secondaryEmail: secondaryEmail.trim() }
        : {}),
    });
  }

  return (
    <Modal isOpen={open} onOpenChange={handleOpenChange}>
      <Modal.Backdrop isDismissable={false}>
        <Modal.Container className="mx-3 w-full max-w-lg sm:mx-auto">
          <Modal.Dialog>
            <Modal.Header className="flex items-start gap-3">
              <Modal.Heading className="min-w-0 flex-1 break-words">
                {t('contracts:counterpartySignatureTitle')}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex min-w-0 flex-col gap-4">
              <div className="grid gap-1.5 text-sm font-medium">
                <span>
                  {t('contracts:counterpartySignRequired')}
                  <span className="text-red-500" aria-hidden>
                    {' '}
                    *
                  </span>
                </span>
                <RadioGroup
                  name="counterparty-sign-required"
                  value={signRequired || undefined}
                  onValueChange={onSignRequiredChange}
                  className="flex flex-row flex-wrap items-center gap-x-8 gap-y-2"
                >
                  <label
                    htmlFor="sig-required-yes"
                    className="inline-flex h-10 cursor-pointer items-center gap-2.5 text-sm font-normal text-foreground"
                  >
                    <RadioGroupItem id="sig-required-yes" value="yes" />
                    {t('contracts:yes')}
                  </label>
                  <label
                    htmlFor="sig-required-no"
                    className="inline-flex h-10 cursor-pointer items-center gap-2.5 text-sm font-normal text-foreground"
                  >
                    <RadioGroupItem id="sig-required-no" value="no" />
                    {t('contracts:no')}
                  </label>
                </RadioGroup>
                {showErrors && !signRequired ? (
                  <span className="text-xs font-normal text-red-500">
                    {requiredMsg}
                  </span>
                ) : null}
              </div>

              {signRequired === 'yes' ? (
                <div className="grid gap-1.5 text-sm font-medium">
                  <span>
                    {t('contracts:counterpartySignMethod')}
                    <span className="text-red-500" aria-hidden>
                      {' '}
                      *
                    </span>
                  </span>
                  <RadioGroup
                    name="counterparty-signature-format"
                    value={signatureFormat || undefined}
                    onValueChange={onFormatChange}
                    className="flex flex-row flex-wrap items-center gap-x-8 gap-y-2"
                  >
                    <label
                      htmlFor="sig-manual"
                      className="inline-flex h-10 cursor-pointer items-center gap-2.5 text-sm font-normal text-foreground"
                    >
                      <RadioGroupItem id="sig-manual" value="manual" />
                      {t('contracts:manual')}
                    </label>
                    <label
                      htmlFor="sig-digital"
                      className="inline-flex h-10 cursor-pointer items-center gap-2.5 text-sm font-normal text-foreground"
                    >
                      <RadioGroupItem id="sig-digital" value="digital" />
                      {t('contracts:digital')}
                    </label>
                  </RadioGroup>
                  {showErrors && !signatureFormat ? (
                    <span className="text-xs font-normal text-red-500">
                      {requiredMsg}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {signRequired === 'yes' && signatureFormat === 'digital' ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>
                      {t('contracts:primaryName')}
                      <span className="text-red-500" aria-hidden>
                        {' '}
                        *
                      </span>
                    </span>
                    <input
                      value={primaryName}
                      onChange={(e) => setPrimaryName(e.target.value)}
                      className={inputClassName}
                      autoComplete="name"
                    />
                    {showErrors && !primaryName.trim() ? (
                      <span className="text-xs font-normal text-red-500">
                        {requiredMsg}
                      </span>
                    ) : null}
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>
                      {t('contracts:primaryEmail')}
                      <span className="text-red-500" aria-hidden>
                        {' '}
                        *
                      </span>
                    </span>
                    <input
                      type="email"
                      value={primaryEmail}
                      onChange={(e) => setPrimaryEmail(e.target.value)}
                      className={inputClassName}
                      autoComplete="email"
                    />
                    {showErrors && !primaryEmail.trim() ? (
                      <span className="text-xs font-normal text-red-500">
                        {requiredMsg}
                      </span>
                    ) : showErrors && !isValidEmail(primaryEmail) ? (
                      <span className="text-xs font-normal text-red-500">
                        {invalidEmailMsg}
                      </span>
                    ) : null}
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>{t('contracts:secondaryName')}</span>
                    <input
                      value={secondaryName}
                      onChange={(e) => setSecondaryName(e.target.value)}
                      className={inputClassName}
                      autoComplete="name"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>{t('contracts:secondaryEmail')}</span>
                    <input
                      type="email"
                      value={secondaryEmail}
                      onChange={(e) => setSecondaryEmail(e.target.value)}
                      className={inputClassName}
                      autoComplete="email"
                    />
                    {showErrors &&
                    secondaryEmail.trim() &&
                    !isValidEmail(secondaryEmail) ? (
                      <span className="text-xs font-normal text-red-500">
                        {invalidEmailMsg}
                      </span>
                    ) : null}
                  </label>
                </div>
              ) : null}
            </Modal.Body>
            <Modal.Footer className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full cursor-pointer sm:w-auto"
                disabled={submitting}
                onClick={() => handleOpenChange(false)}
              >
                {t('common:cancel')}
              </Button>
              <Button
                type="button"
                size="sm"
                className="w-full cursor-pointer sm:w-auto"
                variant="success"
                disabled={!canSubmit || submitting}
                onClick={handleConfirm}
              >
                {submitting
                  ? t('contracts:formSubmitting')
                  : t('contracts:submit')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
