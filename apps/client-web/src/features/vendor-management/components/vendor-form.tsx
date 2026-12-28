import { useEffect, useState } from 'react';
import { Button, Input, Label } from '@heroui/react';
import { useForm } from '@tanstack/react-form';
import { useTranslation } from '@clm/language';
import { ImageUploader } from '../../../components/image-uploader/index.js';
import type { UploadedFileMeta } from '../../../components/image-uploader/upload-api.js';
import {
  useCitiesDropdown,
  useCountriesDropdown,
  useStatesDropdown,
} from '../../form-builder/api/queries.js';
import { useVendorCategoryOptions, useVendorDetail } from '../api/queries.js';
import { vendorsApi } from '../api/vendors-api.js';
import { RequiredLabel } from '../../user-management/components/shared/entity-ui.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { MultiSelect } from '../../user-management/components/shared/multi-select.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import {
  umFieldErrorClass,
  umFormGridClass,
  umFormSectionClass,
  umInputClass,
  umInputErrorClass,
  umReadOnlyInputClass,
  umTextareaClass,
} from '../../user-management/components/shared/um-styles.js';

type FormValues = {
  organisationName: string;
  organisationCode: string;
  legalName: string;
  tradeName: string;
  categoryIds: string[];
  industry: string;
  description: string;
  logoPreviewUrl: string;
  email: string;
  phone: string;
  contactPersonName: string;
  secondaryContactName: string;
  secondaryEmail: string;
  alternatePhone: string;
  fax: string;
  websiteUrl: string;
  linkedinUrl: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  zipCode: string;
  countryId: string;
  stateId: string;
  cityId: string;
};

function emptyValues(): FormValues {
  return {
    organisationName: '',
    organisationCode: '',
    legalName: '',
    tradeName: '',
    categoryIds: [],
    industry: '',
    description: '',
    logoPreviewUrl: '',
    email: '',
    phone: '',
    contactPersonName: '',
    secondaryContactName: '',
    secondaryEmail: '',
    alternatePhone: '',
    fax: '',
    websiteUrl: '',
    linkedinUrl: '',
    addressLine1: '',
    addressLine2: '',
    landmark: '',
    zipCode: '',
    countryId: '',
    stateId: '',
    cityId: '',
  };
}

export function VendorForm({
  vendorId,
  readOnly = false,
  onSaved,
  onCreated,
}: {
  vendorId?: string;
  /** View mode — all fields locked, no save. */
  readOnly?: boolean;
  onSaved: () => void | Promise<void>;
  onCreated: (id?: string) => void;
}) {
  const { t } = useTranslation();
  const detail = useVendorDetail(vendorId ?? '');
  const categoryOptions = useVendorCategoryOptions();
  const isCreate = !vendorId;
  const ownRecord = detail.data?.ownRecord === true;
  const lockIdentity = ownRecord;
  const [nameError, setNameError] = useState('');
  const [codeError, setCodeError] = useState('');
  const [hydrated, setHydrated] = useState(!vendorId);
  const [pendingLogo, setPendingLogo] = useState<UploadedFileMeta | null>(null);
  const [logoCleared, setLogoCleared] = useState(false);

  const form = useForm({
    defaultValues: emptyValues(),
    onSubmit: async ({ value }) => {
      setNameError('');
      setCodeError('');
      if (!value.organisationName.trim()) {
        const msg = t('vendors:validation.nameRequired');
        setNameError(msg);
        toastError(msg);
        return;
      }
      const organisationCode = value.organisationCode.trim().toUpperCase();
      if (!/^[A-Z]{1,10}$/.test(organisationCode)) {
        const msg = t('vendors:validation.codeInvalid');
        setCodeError(msg);
        toastError(msg);
        return;
      }

      if (!value.contactPersonName.trim()) {
        toastError(t('vendors:validation.contactRequired'));
        return;
      }
      if (isCreate) {
        const email = value.email.trim();
        if (!email) {
          toastError(t('vendors:validation.emailRequired'));
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          toastError(t('vendors:validation.emailInvalid'));
          return;
        }
        if (!value.addressLine1.trim()) {
          toastError(t('vendors:validation.addressRequired'));
          return;
        }
        if (!value.zipCode.trim()) {
          toastError(t('vendors:validation.zipRequired'));
          return;
        }
        if (!value.countryId) {
          toastError(t('vendors:validation.countryRequired'));
          return;
        }
        if (!value.stateId) {
          toastError(t('vendors:validation.stateRequired'));
          return;
        }
        if (!value.cityId) {
          toastError(t('vendors:validation.cityRequired'));
          return;
        }
      }

      const body = {
        organisationName: value.organisationName.trim(),
        organisationCode,
        legalName: value.legalName || null,
        tradeName: value.tradeName || null,
        categoryIds: value.categoryIds,
        industry: value.industry || null,
        description: value.description || null,
        email: value.email || null,
        phone: value.phone || null,
        contactPersonName: value.contactPersonName || null,
        secondaryContactName: value.secondaryContactName || null,
        secondaryEmail: value.secondaryEmail || null,
        alternatePhone: value.alternatePhone || null,
        fax: value.fax || null,
        websiteUrl: value.websiteUrl || null,
        linkedinUrl: value.linkedinUrl || null,
        addressLine1: value.addressLine1 || null,
        addressLine2: value.addressLine2 || null,
        landmark: value.landmark || null,
        zipCode: value.zipCode || null,
        countryId: value.countryId || null,
        stateId: value.stateId || null,
        cityId: value.cityId || null,
        ...(pendingLogo
          ? {
              logo: {
                fileKey: pendingLogo.fileKey,
                originalFileName: pendingLogo.originalFileName,
                contentType: pendingLogo.contentType,
                sizeBytes: pendingLogo.sizeBytes,
              },
            }
          : logoCleared
            ? { logo: null }
            : {}),
      };

      try {
        if (vendorId) {
          const { email: _email, ...updateBody } = body;
          void _email;
          await vendorsApi.update(vendorId, updateBody);
          toastSuccess(t('vendors:toast.updated'));
          await onSaved();
        } else {
          const res = await vendorsApi.create(body);
          toastSuccess(t('vendors:toast.created'));
          onCreated(res.id);
        }
      } catch (e) {
        const message =
          e instanceof Error ? e.message : t('vendors:errors.saveFailed');
        toastError(
          message.includes('Email is already in use')
            ? t('vendors:validation.emailAlreadyUsed')
            : message,
        );
      }
    },
  });

  useEffect(() => {
    if (!vendorId || !detail.data || hydrated) return;
    const d = detail.data;
    form.setFieldValue('organisationName', d.organisationName);
    form.setFieldValue('organisationCode', d.organisationCode);
    form.setFieldValue('legalName', d.legalName ?? '');
    form.setFieldValue('tradeName', d.tradeName ?? '');
    form.setFieldValue(
      'categoryIds',
      d.categories.map((category) => category.id),
    );
    form.setFieldValue('industry', d.industry ?? '');
    form.setFieldValue('description', d.description ?? '');
    form.setFieldValue('logoPreviewUrl', d.logoUrl ?? '');
    setPendingLogo(null);
    setLogoCleared(false);
    form.setFieldValue('email', d.email ?? '');
    form.setFieldValue('phone', d.phone ?? '');
    form.setFieldValue('contactPersonName', d.contactPersonName ?? '');
    form.setFieldValue('secondaryContactName', d.secondaryContactName ?? '');
    form.setFieldValue('secondaryEmail', d.secondaryEmail ?? '');
    form.setFieldValue('alternatePhone', d.alternatePhone ?? '');
    form.setFieldValue('fax', d.fax ?? '');
    form.setFieldValue('websiteUrl', d.websiteUrl ?? '');
    form.setFieldValue('linkedinUrl', d.linkedinUrl ?? '');
    form.setFieldValue('addressLine1', d.addressLine1 ?? '');
    form.setFieldValue('addressLine2', d.addressLine2 ?? '');
    form.setFieldValue('landmark', d.landmark ?? '');
    form.setFieldValue('zipCode', d.zipCode ?? '');
    form.setFieldValue('countryId', d.countryId ?? '');
    form.setFieldValue('stateId', d.stateId ?? '');
    form.setFieldValue('cityId', d.cityId ?? '');
    setHydrated(true);
  }, [vendorId, detail.data, hydrated, form]);

  const countries = useCountriesDropdown();

  if (vendorId && detail.isLoading) {
    return <p className="text-brand-muted text-sm">{t('common:loading')}</p>;
  }
  if (vendorId && (detail.isError || !detail.data)) {
    return (
      <p className="text-danger text-sm">{t('vendors:errors.notFound')}</p>
    );
  }

  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (readOnly) return;
        void form.handleSubmit();
      }}
    >
      <form.Subscribe selector={(s) => s.values.logoPreviewUrl}>
        {(logoPreviewUrl) =>
          readOnly && logoPreviewUrl ? (
            <section className="flex items-center gap-4">
              <img
                src={logoPreviewUrl}
                alt=""
                className="border-brand-border h-16 w-16 shrink-0 rounded-full border object-cover"
              />
              <div>
                <p className="text-sm font-semibold">
                  {detail.data?.organisationName}
                </p>
                <p className="text-brand-muted text-xs">
                  {detail.data?.organisationCode}
                </p>
              </div>
            </section>
          ) : null
        }
      </form.Subscribe>

      <fieldset
        disabled={readOnly}
        className="min-w-0 space-y-8 border-0 p-0 disabled:opacity-90"
      >
      <section className={umFormSectionClass}>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-brand-muted">
          {t('vendors:form.identity')}
        </h2>
        <div className={umFormGridClass}>
          <form.Field name="organisationName">
            {(field) => (
              <div className="space-y-1.5">
                <RequiredLabel>
                  {t('vendors:fields.organisationName')}
                </RequiredLabel>
                <Input
                  className={
                    lockIdentity
                      ? umReadOnlyInputClass
                      : nameError
                        ? umInputErrorClass
                        : umInputClass
                  }
                  readOnly={lockIdentity}
                  disabled={lockIdentity}
                  placeholder={t('vendors:placeholders.organisationName')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {nameError ? (
                  <p className={umFieldErrorClass}>{nameError}</p>
                ) : null}
              </div>
            )}
          </form.Field>
          <form.Field name="organisationCode">
            {(field) => (
              <div className="space-y-1.5">
                <RequiredLabel>
                  {t('vendors:fields.organisationCode')}
                </RequiredLabel>
                <Input
                  className={
                    lockIdentity
                      ? umReadOnlyInputClass
                      : codeError
                        ? umInputErrorClass
                        : umInputClass
                  }
                  readOnly={lockIdentity}
                  disabled={lockIdentity}
                  placeholder={t('vendors:placeholders.organisationCode')}
                  value={field.state.value}
                  maxLength={10}
                  autoCapitalize="characters"
                  onChange={(e) => {
                    const next = e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z]/g, '')
                      .slice(0, 10);
                    field.handleChange(next);
                    if (codeError) setCodeError('');
                  }}
                />
                {codeError ? (
                  <p className={umFieldErrorClass}>{codeError}</p>
                ) : null}
              </div>
            )}
          </form.Field>
          <form.Field name="legalName">
            {(field) => (
              <div className="space-y-1.5">
                <Label>{t('vendors:fields.legalName')}</Label>
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.legalName')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="tradeName">
            {(field) => (
              <div className="space-y-1.5">
                <Label>{t('vendors:fields.tradeName')}</Label>
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.tradeName')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="categoryIds">
            {(field) => (
              <div className="space-y-1.5">
                <Label>{t('vendors:fields.organisationType')}</Label>
                <MultiSelect
                  searchable
                  disabled={
                    readOnly || categoryOptions.isLoading || categoryOptions.isError
                  }
                  options={
                    categoryOptions.data?.map((category) => ({
                      value: category.id,
                      label: category.name,
                    })) ?? []
                  }
                  placeholder={t('vendors:placeholders.organisationType')}
                  value={field.state.value}
                  onChange={field.handleChange}
                />
                {categoryOptions.isError ? (
                  <p className={umFieldErrorClass}>
                    {t('vendors:errors.categoryOptionsFailed')}
                  </p>
                ) : null}
              </div>
            )}
          </form.Field>
          <form.Field name="industry">
            {(field) => (
              <div className="space-y-1.5">
                <Label>{t('vendors:fields.industry')}</Label>
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.industry')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="description">
            {(field) => (
              <div className="space-y-1.5 sm:col-span-2">
                <Label>{t('vendors:fields.description')}</Label>
                <textarea
                  className={umTextareaClass}
                  placeholder={t('vendors:placeholders.description')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
        </div>
      </section>

      {!readOnly ? (
      <section className={umFormSectionClass}>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-brand-muted">
          {t('vendors:form.logo')}
        </h2>
        <form.Subscribe selector={(s) => s.values.logoPreviewUrl}>
          {(previewUrl) => (
            <div className="flex flex-wrap items-center gap-4">
              <ImageUploader
                value={previewUrl || null}
                label={t('vendors:fields.logo')}
                presignPath="/profile/presign-upload"
                uploadPurpose="avatar"
                onChange={(_file, nextPreview, uploaded) => {
                  form.setFieldValue('logoPreviewUrl', nextPreview ?? '');
                  setPendingLogo(uploaded ?? null);
                  setLogoCleared(nextPreview == null);
                }}
              />
              <p className="text-brand-muted text-xs">
                {t('vendors:form.logoHint')}
              </p>
            </div>
          )}
        </form.Subscribe>
      </section>
      ) : null}

      <section className={umFormSectionClass}>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-brand-muted">
          {t('vendors:form.contact')}
        </h2>
        <div className={umFormGridClass}>
          <form.Field name="contactPersonName">
            {(field) => (
              <div className="space-y-1.5">
                <RequiredLabel>{t('vendors:fields.contactPersonName')}</RequiredLabel>
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.contactPersonName')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="email">
            {(field) => (
              <div className="space-y-1.5">
                <RequiredLabel>{t('vendors:fields.email')}</RequiredLabel>
                <Input
                  type="email"
                  className={isCreate ? umInputClass : umReadOnlyInputClass}
                  placeholder={t('vendors:placeholders.email')}
                  value={field.state.value}
                  readOnly={!isCreate}
                  disabled={!isCreate}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="secondaryContactName">
            {(field) => (
              <div className="space-y-1.5">
                <Label>{t('vendors:fields.secondaryContactName')}</Label>
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.secondaryContactName')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="secondaryEmail">
            {(field) => (
              <div className="space-y-1.5">
                <Label>{t('vendors:fields.secondaryEmail')}</Label>
                <Input
                  type="email"
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.secondaryEmail')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          {(
            [
              ['phone', 'phone'],
              ['alternatePhone', 'alternatePhone'],
              ['fax', 'fax'],
              ['websiteUrl', 'websiteUrl'],
              ['linkedinUrl', 'linkedinUrl'],
            ] as const
          ).map(([name, labelKey]) => (
            <form.Field key={name} name={name}>
              {(field) => (
                <div className="space-y-1.5">
                  <Label>{t(`vendors:fields.${labelKey}`)}</Label>
                  <Input
                    className={umInputClass}
                    placeholder={t(`vendors:placeholders.${labelKey}`)}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                </div>
              )}
            </form.Field>
          ))}
        </div>
      </section>

      <section className={umFormSectionClass}>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-brand-muted">
          {t('vendors:form.address')}
        </h2>
        <div className={umFormGridClass}>
          <form.Field name="addressLine1">
            {(field) => (
              <div className="space-y-1.5">
                {isCreate ? (
                  <RequiredLabel>{t('vendors:fields.addressLine1')}</RequiredLabel>
                ) : (
                  <Label>{t('vendors:fields.addressLine1')}</Label>
                )}
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.addressLine1')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="addressLine2">
            {(field) => (
              <div className="space-y-1.5">
                <Label>{t('vendors:fields.addressLine2')}</Label>
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.addressLine2')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="landmark">
            {(field) => (
              <div className="space-y-1.5">
                <Label>{t('vendors:fields.landmark')}</Label>
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.landmark')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="zipCode">
            {(field) => (
              <div className="space-y-1.5">
                {isCreate ? (
                  <RequiredLabel>{t('vendors:fields.zipCode')}</RequiredLabel>
                ) : (
                  <Label>{t('vendors:fields.zipCode')}</Label>
                )}
                <Input
                  className={umInputClass}
                  placeholder={t('vendors:placeholders.zipCode')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>

          <form.Field name="countryId">
            {(field) => (
              <div className="space-y-1.5">
                {isCreate ? (
                  <RequiredLabel>{t('vendors:fields.country')}</RequiredLabel>
                ) : (
                  <Label>{t('vendors:fields.country')}</Label>
                )}
                <UmSelect
                  value={field.state.value}
                  disabled={readOnly}
                  onChange={(v) => {
                    field.handleChange(v);
                    form.setFieldValue('stateId', '');
                    form.setFieldValue('cityId', '');
                  }}
                  placeholder={t('vendors:fields.selectCountry')}
                  options={
                    countries.data?.map((c) => ({
                      id: c.id,
                      label: c.label,
                    })) ?? []
                  }
                />
              </div>
            )}
          </form.Field>

          <form.Subscribe selector={(s) => s.values.countryId}>
            {(countryId) => (
              <StateField
                form={form}
                countryId={countryId}
                readOnly={readOnly}
                required={isCreate}
                onStateChange={() => form.setFieldValue('cityId', '')}
              />
            )}
          </form.Subscribe>

          <form.Subscribe
            selector={(s) => [s.values.countryId, s.values.stateId] as const}
          >
            {([countryId, stateId]) => (
              <CityField
                form={form}
                countryId={countryId}
                stateId={stateId}
                readOnly={readOnly}
                required={isCreate}
              />
            )}
          </form.Subscribe>
        </div>
      </section>
      </fieldset>

      {!readOnly ? (
        <div className="flex justify-end gap-2">
          <Button
            type="submit"
            className="bg-accent text-accent-foreground cursor-pointer rounded-lg"
          >
            {vendorId ? t('vendors:actions.save') : t('vendors:actions.create')}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function StateField({
  form,
  countryId,
  readOnly,
  required,
  onStateChange,
}: {
  // ponytail: TanStack FormApi generics don't pass cleanly to child components
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: any;
  countryId: string;
  readOnly?: boolean;
  required?: boolean;
  onStateChange: () => void;
}) {
  const { t } = useTranslation();
  const states = useStatesDropdown(countryId);
  return (
    <form.Field name="stateId">
      {(field: {
        state: { value: string };
        handleChange: (v: string) => void;
      }) => (
        <div className="space-y-1.5">
          {required ? (
            <RequiredLabel>{t('vendors:fields.state')}</RequiredLabel>
          ) : (
            <Label>{t('vendors:fields.state')}</Label>
          )}
          <UmSelect
            value={String(field.state.value ?? '')}
            disabled={readOnly || !countryId}
            onChange={(v) => {
              field.handleChange(v);
              onStateChange();
            }}
            placeholder={t('vendors:fields.selectState')}
            options={
              states.data?.map((s) => ({
                id: s.id,
                label: s.label,
              })) ?? []
            }
          />
        </div>
      )}
    </form.Field>
  );
}

function CityField({
  form,
  countryId,
  stateId,
  readOnly,
  required,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: any;
  countryId: string;
  stateId: string;
  readOnly?: boolean;
  required?: boolean;
}) {
  const { t } = useTranslation();
  const cities = useCitiesDropdown(stateId, countryId);
  return (
    <form.Field name="cityId">
      {(field: {
        state: { value: string };
        handleChange: (v: string) => void;
      }) => (
        <div className="space-y-1.5">
          {required ? (
            <RequiredLabel>{t('vendors:fields.city')}</RequiredLabel>
          ) : (
            <Label>{t('vendors:fields.city')}</Label>
          )}
          <UmSelect
            value={String(field.state.value ?? '')}
            disabled={readOnly || !stateId}
            onChange={(v) => field.handleChange(v)}
            placeholder={t('vendors:fields.selectCity')}
            options={
              cities.data?.map((c) => ({
                id: c.id,
                label: c.label,
              })) ?? []
            }
          />
        </div>
      )}
    </form.Field>
  );
}
