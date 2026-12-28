import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { TENANT_REGIONS, TENANT_STATUSES } from '../lib/feature-catalog.js';
import {
  checkDomainAvailability,
  fetchDomainConfig,
  type TenantUpdate,
  type TenantWrite,
} from '../api/tenants-api.js';
import {
  Button,
  Checkbox,
  Input,
  Select,
  TextArea,
} from '../../../components/ui/index.js';

export type TenantFormValues = TenantWrite;

/** Maps form values to the partial update payload expected by updateTenant. */
export function toUpdatePayload(values: TenantFormValues): TenantUpdate {
  return {
    name: values.name,
    email: values.email,
    domain: values.domain,
    status: values.status,
    maxUsers: values.maxUsers,
    storageQuotaGb: values.storageQuotaGb,
    region: values.region,
    description: values.description,
    businessUseCase: values.businessUseCase,
    expectedUserCount: values.expectedUserCount,
    ...(values.termsAcceptedAt
      ? { termsAcceptedAt: values.termsAcceptedAt }
      : {}),
  };
}

type Props = {
  mode: 'create' | 'edit';
  initial: TenantFormValues;
  submitting?: boolean;
  submittingReview?: boolean;
  readOnly?: boolean;
  lockEmail?: boolean;
  error?: string | null;
  onSubmit: (values: TenantFormValues) => void;
  onSubmitForReview?: (values: TenantFormValues) => void;
  onCancel?: () => void;
};

function normalize(values: TenantFormValues): TenantFormValues {
  return {
    ...values,
    name: values.name.trim(),
    email: values.email.trim().toLowerCase(),
    domain: values.domain.trim().toLowerCase(),
    description: values.description?.trim() ?? '',
    businessUseCase: values.businessUseCase?.trim() ?? '',
    maxUsers: Math.max(1, Number(values.maxUsers) || 1),
    storageQuotaGb: Math.max(1, Number(values.storageQuotaGb) || 1),
    expectedUserCount:
      values.expectedUserCount == null || Number.isNaN(Number(values.expectedUserCount))
        ? null
        : Math.max(0, Number(values.expectedUserCount)),
  };
}

function extractPrefix(
  fullDomain?: string | null,
  suffix = '-clm.dev.sstcloud.app',
): string {
  if (!fullDomain) return '';
  const trimmed = fullDomain.trim().toLowerCase();
  if (trimmed.endsWith(suffix)) {
    return trimmed.slice(0, -suffix.length);
  }
  if (trimmed.includes('.')) {
    return trimmed.split('.')[0] || '';
  }
  return trimmed;
}

export function TenantForm({
  mode,
  initial,
  submitting,
  submittingReview,
  readOnly,
  lockEmail,
  error,
  onSubmit,
  onSubmitForReview,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const [values, setValues] = useState<TenantFormValues>(initial);
  const [domainSuffix, setDomainSuffix] = useState('-clm.dev.sstcloud.app');
  const [domainPrefix, setDomainPrefix] = useState(() =>
    extractPrefix(initial.domain, '-clm.dev.sstcloud.app'),
  );
  const [domainStatus, setDomainStatus] = useState<
    'idle' | 'checking' | 'available' | 'unavailable'
  >('idle');
  const [domainReason, setDomainReason] = useState<string | null>(null);
  const acceptedAt = initial.termsAcceptedAt ?? null;
  const termsLocked = Boolean(acceptedAt);
  const [termsAgreed, setTermsAgreed] = useState(termsLocked);

  const busy = Boolean(submitting || submittingReview);
  const disabled = Boolean(readOnly || busy);
  const domainBlocked =
    !domainPrefix.trim() ||
    domainStatus === 'unavailable' ||
    domainStatus === 'checking';

  useEffect(() => {
    fetchDomainConfig()
      .then((cfg) => {
        if (cfg?.suffix) {
          setDomainSuffix(cfg.suffix);
          setDomainPrefix(extractPrefix(initial.domain, cfg.suffix));
        }
      })
      .catch(() => {});
  }, [initial.domain]);

  useEffect(() => {
    setValues(initial);
    setDomainPrefix(extractPrefix(initial.domain, domainSuffix));
  }, [initial, domainSuffix]);

  useEffect(() => {
    setTermsAgreed(Boolean(initial.termsAcceptedAt));
  }, [initial.termsAcceptedAt]);

  useEffect(() => {
    const trimmed = domainPrefix.trim().toLowerCase();
    if (!trimmed) {
      setDomainStatus('idle');
      setDomainReason(null);
      return;
    }

    if (trimmed.length < 2) {
      setDomainStatus('unavailable');
      setDomainReason('Prefix must be at least 2 characters.');
      return;
    }

    if (trimmed.endsWith('-')) {
      setDomainStatus('unavailable');
      setDomainReason('Prefix cannot end with a hyphen.');
      return;
    }

    if (
      mode === 'edit' &&
      extractPrefix(initial.domain, domainSuffix) === trimmed
    ) {
      setDomainStatus('available');
      setDomainReason(null);
      return;
    }

    setDomainStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await checkDomainAvailability(trimmed);
        if (res.available) {
          setDomainStatus('available');
          setDomainReason(null);
        } else {
          setDomainStatus('unavailable');
          setDomainReason(
            res.reason || 'This domain prefix is already registered.',
          );
        }
      } catch {
        setDomainStatus('unavailable');
        setDomainReason('Could not check domain availability.');
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [domainPrefix, mode, initial.domain, domainSuffix]);

  function handlePrefixChange(raw: string) {
    const clean = raw
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/^-+/, '');
    setDomainPrefix(clean);
    const fullDomain = clean ? `${clean}${domainSuffix}` : '';
    set('domain', fullDomain);
  }

  function set<K extends keyof TenantFormValues>(
    key: K,
    value: TenantFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (readOnly || domainBlocked) return;
    onSubmit(normalize(values));
  }

  function handleSubmitForReview() {
    if (readOnly || domainBlocked || !onSubmitForReview) return;
    if (!termsAgreed) return;
    onSubmitForReview(
      normalize({
        ...values,
        termsAcceptedAt: acceptedAt ?? new Date().toISOString(),
      }),
    );
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      {mode === 'create' ? (
        <p className="admin-callout">{t('tenantManagement:restrictionNote')}</p>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          id="tenantName"
          label={t('tenantManagement:fields.tenantName')}
          required
          autoComplete="organization"
          disabled={disabled}
          value={values.name}
          onChange={(v) => set('name', v)}
          className="sm:col-span-2"
        />

        <Input
          id="tenantEmail"
          type="email"
          label={t('tenantManagement:fields.inviteEmail')}
          required
          autoComplete="email"
          disabled={disabled || lockEmail}
          value={values.email}
          onChange={(v) => set('email', v)}
          className="sm:col-span-2"
        />

        <div className={mode === 'edit' ? undefined : 'sm:col-span-2'}>
          <label
            htmlFor="domain-prefix"
            className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5"
          >
            {t('tenantManagement:fields.domainName')} <span aria-hidden className="text-red-500">*</span>
          </label>
          <div className="flex rounded-md border border-[var(--admin-border)] bg-[var(--admin-surface,white)] shadow-xs transition-colors focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 overflow-hidden">
            <input
              id="domain-prefix"
              type="text"
              required
              disabled={disabled}
              placeholder="company-name"
              value={domainPrefix}
              onChange={(e) => handlePrefixChange(e.target.value)}
              className="block w-full min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-sm text-[var(--admin-text)] font-mono placeholder:text-[var(--admin-muted)] focus:outline-none disabled:opacity-50"
            />
            <div className="inline-flex items-center border-l border-[var(--admin-border)] bg-[var(--admin-muted-bg,rgba(0,0,0,0.03))] px-3 text-xs font-mono text-neutral-600 dark:text-neutral-400 select-none">
              {domainSuffix}
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="text-[var(--admin-muted)]">
              Product Hostname:{' '}
              <span className="font-mono font-medium text-neutral-800 dark:text-neutral-200">
                {domainPrefix ? `${domainPrefix}${domainSuffix}` : `[name]${domainSuffix}`}
              </span>
            </span>
            {domainStatus === 'checking' ? (
              <span className="inline-flex items-center gap-1.5 text-neutral-500">
                <Spinner size="sm" /> Checking prefix…
              </span>
            ) : domainStatus === 'available' ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
                Domain available
              </span>
            ) : domainStatus === 'unavailable' ? (
              <span
                className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400"
                role="alert"
              >
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
                {domainReason || 'Domain prefix is already registered.'}
              </span>
            ) : null}
          </div>
        </div>

        <Select
          id="region"
          label={t('tenantManagement:fields.region')}
          required
          disabled={disabled}
          value={values.region}
          onChange={(region) => set('region', region)}
          options={TENANT_REGIONS.map((region) => ({
            id: region,
            label: t(`tenantManagement:regions.${region}`),
          }))}
        />

        {mode === 'edit' ? (
          <Select
            id="status"
            label={t('tenantManagement:fields.status')}
            required
            value={values.status}
            onChange={(status) => set('status', status)}
            disabled
            options={TENANT_STATUSES.map((status) => ({
              id: status,
              label: t(`tenantManagement:statuses.${status}`),
            }))}
          />
        ) : null}

        <Input
          id="maxUsers"
          type="number"
          min={1}
          required
          disabled={disabled}
          label={t('tenantManagement:fields.maxUsers')}
          value={String(values.maxUsers)}
          onChange={(v) => set('maxUsers', Number(v))}
        />

        <Input
          id="storageQuotaGb"
          type="number"
          min={1}
          required
          disabled={disabled}
          label={t('tenantManagement:fields.storageQuotaGb')}
          value={String(values.storageQuotaGb)}
          onChange={(v) => set('storageQuotaGb', Number(v))}
        />

        <Input
          id="expectedUserCount"
          type="number"
          min={0}
          disabled={disabled}
          label="Expected users"
          value={
            values.expectedUserCount == null
              ? ''
              : String(values.expectedUserCount)
          }
          onChange={(v) =>
            set('expectedUserCount', v === '' ? null : Number(v))
          }
        />

        <TextArea
          id="description"
          label="What they want"
          rows={3}
          disabled={disabled}
          value={values.description ?? ''}
          onChange={(v) => set('description', v)}
          className="sm:col-span-2"
        />

        <TextArea
          id="businessUseCase"
          label="Business / use case"
          rows={3}
          disabled={disabled}
          value={values.businessUseCase ?? ''}
          onChange={(v) => set('businessUseCase', v)}
          className="sm:col-span-2"
        />
      </div>

      {onSubmitForReview ? (
        <Checkbox
          id="termsAccepted"
          checked={termsAgreed}
          disabled={disabled}
          readOnly={termsLocked}
          onChange={setTermsAgreed}
          label={
            <span className="font-normal">
              {t('tenantManagement:legal.agreeLead')}{' '}
              <Link
                to="/legal/terms"
                target="_blank"
                rel="noreferrer"
                className="font-medium underline"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                {t('tenantManagement:legal.termsLink')}
              </Link>{' '}
              {t('tenantManagement:legal.and')}{' '}
              <Link
                to="/legal/privacy"
                target="_blank"
                rel="noreferrer"
                className="font-medium underline"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                {t('tenantManagement:legal.privacyLink')}
              </Link>
            </span>
          }
          description={
            termsLocked && acceptedAt
              ? t('tenantManagement:legal.acceptedOn', {
                  date: new Date(acceptedAt).toLocaleDateString(),
                })
              : t('tenantManagement:legal.required')
          }
        />
      ) : null}

      {error ? (
        <p className="text-sm text-[var(--admin-danger)]" role="alert">
          {error}
        </p>
      ) : null}

      <div className="admin-cta-row justify-end">
        {onCancel ? (
          <Button type="button" variant="ghost" onPress={onCancel} isDisabled={busy}>
            Cancel
          </Button>
        ) : null}
        {onSubmitForReview ? (
          <Button
            type="button"
            tone="accent"
            isDisabled={disabled || domainBlocked || !termsAgreed}
            isPending={Boolean(submittingReview)}
            onPress={handleSubmitForReview}
          >
            Submit for review
          </Button>
        ) : null}
        <Button
          type="submit"
          isDisabled={disabled || domainBlocked}
          isPending={Boolean(submitting)}
        >
          {mode === 'create' ? 'Create' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
