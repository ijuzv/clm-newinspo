import { useEffect, useState } from 'react';
import { Button, Input, Label } from '@heroui/react';
import { useLanguage, useTranslation } from '@clm/language';
import { ImageUploader } from '../../../components/image-uploader/index.js';
import type { UploadedFileMeta } from '../../../components/image-uploader/upload-api.js';
import { ThemeModeSwitcher } from '../../../components/theme-mode-switcher.js';
import { PermissionGate } from '../../../lib/permissions/index.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import { setAppDateTimeFormats } from '../../../lib/datetime/format-app-date.js';
import {
  applyBrandTheme,
  brandNeedsContrastAdjust,
  normalizeHexColor,
  resolveBrandColors,
} from '../../../lib/preferences/brand-theme.js';
import {
  umFormGridClass,
  umFormSectionClass,
  umInputClass,
  umPrimaryBtnClass,
} from '../../user-management/components/shared/um-styles.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import { useConfigurationsMutations } from '../api/queries.js';
import {
  DATE_FORMAT_OPTIONS,
  TIME_FORMAT_OPTIONS,
  type DateFormatId,
  type PlatformLanguage,
  type PlatformSettings,
  type TimeFormatId,
} from '../api/types.js';

type Props = {
  value: PlatformSettings;
};

function toPlatformLanguage(code: string): PlatformLanguage {
  return code.startsWith('ar') ? 'ar' : 'en';
}

export function PlatformSettingsPanel({ value }: Props) {
  const { t } = useTranslation();
  const { changeLanguage, currentLanguage } = useLanguage();
  const liveTheme = useProfileStore((s) => s.theme);
  const setLanguagePref = useProfileStore((s) => s.setLanguage);
  const liveLang = toPlatformLanguage(currentLanguage);
  const [draft, setDraft] = useState(value);
  const [pendingLogo, setPendingLogo] = useState<UploadedFileMeta | null>(null);
  const [pendingDarkLogo, setPendingDarkLogo] =
    useState<UploadedFileMeta | null>(null);
  const [logoCleared, setLogoCleared] = useState(false);
  const [darkLogoCleared, setDarkLogoCleared] = useState(false);
  const [lightPreview, setLightPreview] = useState<string | null>(
    value.logoPreviewUrl,
  );
  const [darkPreview, setDarkPreview] = useState<string | null>(
    value.darkLogoPreviewUrl,
  );
  const { savePlatform } = useConfigurationsMutations();
  const primaryHex = normalizeHexColor(draft.primaryColor);
  const secondaryHex = normalizeHexColor(draft.secondaryColor);
  const colorsValid = Boolean(primaryHex && secondaryHex);
  const contrastAdjusted =
    primaryHex && secondaryHex
      ? brandNeedsContrastAdjust({
          primaryColor: primaryHex,
          secondaryColor: secondaryHex,
        })
      : false;

  useEffect(() => {
    setDraft({ ...value, theme: liveTheme, language: liveLang });
    setPendingLogo(null);
    setPendingDarkLogo(null);
    setLogoCleared(false);
    setDarkLogoCleared(false);
    setLightPreview(value.logoPreviewUrl);
    setDarkPreview(value.darkLogoPreviewUrl);
    setAppDateTimeFormats(value.dateFormat, value.timeFormat);
  }, [value, liveTheme, liveLang]);

  useEffect(() => {
    if (!primaryHex || !secondaryHex) return;
    applyBrandTheme(
      { primaryColor: primaryHex, secondaryColor: secondaryHex },
      { persist: false },
    );
  }, [primaryHex, secondaryHex]);

  useEffect(() => {
    return () => {
      applyBrandTheme(
        resolveBrandColors(value.primaryColor, value.secondaryColor),
      );
    };
  }, [value.primaryColor, value.secondaryColor]);

  const set = <K extends keyof PlatformSettings>(
    key: K,
    next: PlatformSettings[K],
  ) => setDraft((prev) => ({ ...prev, [key]: next }));

  const onLanguagePress = async (lang: PlatformLanguage) => {
    set('language', lang);
    setLanguagePref(lang);
    await changeLanguage(lang);
  };

  const onSave = async () => {
    if (!primaryHex || !secondaryHex) {
      toastError(t('configurations:platform.colorInvalid'));
      return;
    }
    try {
      await savePlatform.mutateAsync({
        theme: liveTheme,
        language: liveLang,
        timezone: draft.timezone,
        dateFormat: draft.dateFormat,
        timeFormat: draft.timeFormat,
        websiteTitle: draft.websiteTitle,
        primaryColor: primaryHex,
        secondaryColor: secondaryHex,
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
        ...(pendingDarkLogo
          ? {
              darkLogo: {
                fileKey: pendingDarkLogo.fileKey,
                originalFileName: pendingDarkLogo.originalFileName,
                contentType: pendingDarkLogo.contentType,
                sizeBytes: pendingDarkLogo.sizeBytes,
              },
            }
          : darkLogoCleared
            ? { darkLogo: null }
            : {}),
      });
      setAppDateTimeFormats(draft.dateFormat, draft.timeFormat);
      toastSuccess(t('configurations:saved'));
    } catch (e) {
      toastError(
        e instanceof Error ? e.message : t('configurations:saveFailed'),
      );
    }
  };

  return (
    <div className="h-fit w-full space-y-4">
      <section className={umFormSectionClass}>
        <div>
          <h2 className="clm-section-title">
            {t('configurations:platform.theme')}
          </h2>
          <p className="mt-0.5 text-sm text-brand-ink/60">
            {t('configurations:platform.themeHint')}
          </p>
        </div>
        <ThemeModeSwitcher
          ariaLabel={t('configurations:platform.theme')}
          onChange={(theme) => set('theme', theme)}
        />
      </section>

      <section className={umFormSectionClass}>
        <div>
          <h2 className="clm-section-title">
            {t('configurations:platform.branding')}
          </h2>
          <p className="mt-0.5 text-sm text-brand-ink/60">
            {t('configurations:platform.brandingHint')}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-brand-border bg-clm-surface p-4">
            <ImageUploader
              shape="square"
              value={lightPreview}
              label={t('configurations:platform.logoLight')}
              removeLabel={t('configurations:platform.logoRemove')}
              onInvalidType={() =>
                toastError(t('configurations:platform.logoInvalidType'))
              }
              onChange={(_file, preview, uploaded) => {
                setLightPreview(preview);
                setPendingLogo(uploaded ?? null);
                setLogoCleared(preview == null);
              }}
            />
          </div>
          <div className="space-y-3 rounded-xl border border-brand-border bg-clm-surface p-4">
            <ImageUploader
              shape="square"
              value={darkPreview}
              label={t('configurations:platform.logoDark')}
              removeLabel={t('configurations:platform.logoRemove')}
              onInvalidType={() =>
                toastError(t('configurations:platform.logoInvalidType'))
              }
              onChange={(_file, preview, uploaded) => {
                setDarkPreview(preview);
                setPendingDarkLogo(uploaded ?? null);
                setDarkLogoCleared(preview == null);
              }}
            />
          </div>
        </div>

        <div className="w-full space-y-1.5 sm:w-1/2">
          <Label>{t('configurations:platform.websiteTitle')}</Label>
          <p className="text-xs text-brand-ink/50">
            {t('configurations:platform.websiteTitleHint')}
          </p>
          <Input
            className={umInputClass}
            maxLength={120}
            placeholder={t('configurations:platform.websiteTitlePlaceholder')}
            value={draft.websiteTitle ?? ''}
            onChange={(e) => set('websiteTitle', e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <BrandColorField
            label={t('configurations:platform.primaryColor')}
            hint={t('configurations:platform.primaryColorHint')}
            value={draft.primaryColor}
            invalid={!primaryHex}
            invalidLabel={t('configurations:platform.colorInvalid')}
            onChange={(next) => set('primaryColor', next)}
          />
          <BrandColorField
            label={t('configurations:platform.secondaryColor')}
            hint={t('configurations:platform.secondaryColorHint')}
            value={draft.secondaryColor}
            invalid={!secondaryHex}
            invalidLabel={t('configurations:platform.colorInvalid')}
            onChange={(next) => set('secondaryColor', next)}
          />
        </div>
        {contrastAdjusted ? (
          <p className="text-xs text-brand-ink/60">
            {t('configurations:platform.contrastAdjusted')}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-brand-ink/60">
            {t('configurations:platform.colorPreview')}
          </span>
          <span
            className="inline-flex h-8 items-center rounded-md px-3 text-sm text-[var(--accent-foreground,#fff)]"
            style={{ background: primaryHex ?? draft.primaryColor }}
          >
            {t('configurations:save')}
          </span>
          <span
            className="inline-flex h-8 items-center rounded-md border border-brand-border px-3 text-sm"
            style={{ color: secondaryHex ?? draft.secondaryColor }}
          >
            {t('configurations:platform.secondaryColor')}
          </span>
        </div>
      </section>

      <section className={umFormSectionClass}>
        <div>
          <h2 className="clm-section-title">
            {t('configurations:platform.language')}
          </h2>
          <p className="mt-0.5 text-sm text-brand-ink/60">
            {t('configurations:platform.languageHint')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['en', 'ar'] as PlatformLanguage[]).map((lang) => (
            <Button
              key={lang}
              size="sm"
              className="cursor-pointer rounded-xl"
              variant={liveLang === lang ? 'primary' : 'secondary'}
              onPress={() => void onLanguagePress(lang)}
            >
              {lang === 'en' ? 'English' : 'العربية'}
            </Button>
          ))}
        </div>
      </section>

      <section className={umFormSectionClass}>
        <div>
          <h2 className="clm-section-title">
            {t('configurations:platform.dateTimeFormat')}
          </h2>
          <p className="mt-0.5 text-sm text-brand-ink/60">
            {t('configurations:platform.dateTimeFormatHint')}
          </p>
        </div>
        <div className={umFormGridClass}>
          <div className="space-y-1.5">
            <Label>{t('configurations:platform.dateFormat')}</Label>
            <UmSelect
              value={draft.dateFormat}
              onChange={(v) => set('dateFormat', v as DateFormatId)}
              aria-label={t('configurations:platform.dateFormat')}
              options={DATE_FORMAT_OPTIONS.map((fmt) => ({
                id: fmt,
                label: fmt,
              }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t('configurations:platform.timeFormat')}</Label>
            <UmSelect
              value={draft.timeFormat}
              onChange={(v) => set('timeFormat', v as TimeFormatId)}
              aria-label={t('configurations:platform.timeFormat')}
              options={TIME_FORMAT_OPTIONS.map((fmt) => ({
                id: fmt,
                label: fmt,
              }))}
            />
          </div>
        </div>
      </section>

      <PermissionGate permission={PERMISSIONS.EDIT_CONFIGURATIONS_PAGE}>
        <div className="flex justify-end">
          <Button
            variant="primary"
            className={umPrimaryBtnClass}
            isDisabled={savePlatform.isPending || !colorsValid}
            onPress={() => void onSave()}
          >
            {t('configurations:save')}
          </Button>
        </div>
      </PermissionGate>
    </div>
  );
}

function BrandColorField({
  label,
  hint,
  value,
  invalid,
  invalidLabel,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  invalid: boolean;
  invalidLabel: string;
  onChange: (next: string) => void;
}) {
  const picker = normalizeHexColor(value) ?? '#4f46e5';
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <p className="text-xs text-brand-ink/50">{hint}</p>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          className="h-9 w-12 cursor-pointer rounded-md border border-brand-border bg-clm-surface p-1"
          value={picker}
          onChange={(e) => onChange(e.target.value)}
        />
        <Input
          className={umInputClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid}
        />
      </div>
      {invalid ? (
        <p className="text-xs text-danger">{invalidLabel}</p>
      ) : null}
    </div>
  );
}
