import { useEffect, useState } from 'react';
import { Button, Input, Label } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { PermissionGate } from '../../../lib/permissions/index.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import {
  umFormGridClass,
  umFormSectionClass,
  umInputClass,
  umPrimaryBtnClass,
  umReadOnlyInputClass,
} from '../../user-management/components/shared/um-styles.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import { useConfigurationsMutations } from '../api/queries.js';
import { useConfigModuleAccess } from '../use-config-module-access.js';
import {
  TIMESTAMP_FORMAT_LABELS,
  TIMESTAMP_FORMAT_OPTIONS,
  currentModuleCode,
  normalizeSequenceSteps,
  previewModuleCode,
  sanitizeOrgPrefix,
  sanitizeSequenceStepsInput,
  sequencePadFitsNext,
  type ModulePrefixConfig,
  type NumberPartMode,
  type TimestampFormatId,
} from '../api/types.js';

type Props = {
  values: ModulePrefixConfig[];
};

function ModulePrefixSection({
  value,
  onChange,
}: {
  value: ModulePrefixConfig;
  onChange: (next: ModulePrefixConfig) => void;
}) {
  const { t } = useTranslation();
  const previewId = previewModuleCode(value);
  const currentCode = currentModuleCode(value);
  const moduleLabelKey = `configurations:prefix.modules.${value.moduleId}`;
  const moduleLabel = t(moduleLabelKey);
  const title =
    moduleLabel === moduleLabelKey
      ? value.moduleId.charAt(0).toUpperCase() + value.moduleId.slice(1)
      : moduleLabel;
  const workflowRequiredId = `cfg-workflow-required-${value.moduleId}`;

  const set = <K extends keyof ModulePrefixConfig>(
    key: K,
    next: ModulePrefixConfig[K],
  ) => onChange({ ...value, [key]: next });

  return (
    <section className={`${umFormSectionClass} space-y-4`}>
      <div>
        <h2 className="clm-section-title">{title}</h2>
        <p className="mt-0.5 text-sm text-brand-ink/60">
          {t('configurations:prefix.sectionHint', {
            code: value.systemPrefix,
          })}
        </p>
      </div>

      <div className={umFormGridClass}>
        <div className="space-y-1.5">
          <Label htmlFor={`cfg-system-prefix-${value.moduleId}`}>
            {t('configurations:prefix.systemPrefix')}
          </Label>
          <Input
            id={`cfg-system-prefix-${value.moduleId}`}
            className={umReadOnlyInputClass}
            value={value.systemPrefix}
            readOnly
            disabled
          />
          <p className="text-xs text-brand-ink/50">
            {t('configurations:prefix.systemPrefixHint')}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`cfg-org-prefix-${value.moduleId}`}>
            {t('configurations:prefix.orgPrefix')}
          </Label>
          <Input
            id={`cfg-org-prefix-${value.moduleId}`}
            className={umInputClass}
            value={value.orgPrefix}
            maxLength={5}
            autoCapitalize="characters"
            placeholder="ACME"
            onChange={(e) => set('orgPrefix', sanitizeOrgPrefix(e.target.value))}
          />
          <p className="text-xs text-brand-ink/50">
            {t('configurations:prefix.orgPrefixHint')}
          </p>
        </div>
      </div>

      <div className={umFormGridClass}>
        <div className="space-y-1.5">
          <Label>{t('configurations:prefix.format')}</Label>
          <UmSelect
            value={value.numberMode}
            onChange={(v) => set('numberMode', v as NumberPartMode)}
            aria-label={t('configurations:prefix.format')}
            options={[
              {
                id: 'sequence',
                label: t('configurations:prefix.modes.sequence'),
              },
              {
                id: 'timestamp',
                label: t('configurations:prefix.modes.timestamp'),
              },
            ]}
          />
        </div>

        {value.numberMode === 'timestamp' ? (
          <div className="space-y-1.5">
            <Label>{t('configurations:prefix.timestampFormat')}</Label>
            <UmSelect
              value={value.timestampFormat}
              onChange={(v) => set('timestampFormat', v as TimestampFormatId)}
              aria-label={t('configurations:prefix.timestampFormat')}
              options={TIMESTAMP_FORMAT_OPTIONS.map((fmt) => ({
                id: fmt,
                label: TIMESTAMP_FORMAT_LABELS[fmt],
              }))}
            />
            <p className="text-xs text-brand-ink/50">
              {t('configurations:prefix.timestampFormatHint')}
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor={`cfg-seq-steps-${value.moduleId}`}>
              {t('configurations:prefix.sequenceSteps')}
            </Label>
            <Input
              id={`cfg-seq-steps-${value.moduleId}`}
              className={umInputClass}
              value={value.sequenceSteps}
              placeholder="0000"
              maxLength={10}
              inputMode="numeric"
              onChange={(e) =>
                set(
                  'sequenceSteps',
                  sanitizeSequenceStepsInput(e.target.value) || '0',
                )
              }
              onBlur={() =>
                set(
                  'sequenceSteps',
                  normalizeSequenceSteps(value.sequenceSteps),
                )
              }
            />
            <p className="text-xs text-brand-ink/50">
              {t('configurations:prefix.sequenceStepsHint')}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-dashed border-brand-border bg-brand-hover/30 px-3 py-2 text-sm">
        <div>
          <span className="text-brand-ink/60">
            {t('configurations:prefix.preview')}:{' '}
          </span>
          <code className="font-medium text-brand-ink">{previewId}</code>
        </div>
        {currentCode ? (
          <div>
            <span className="text-brand-ink/60">
              {t('configurations:prefix.currentId')}:{' '}
            </span>
            <code className="font-medium text-brand-ink">{currentCode}</code>
          </div>
        ) : null}
      </div>

      {value.moduleId === 'rfp' ? (
        <div className="border-t border-brand-border pt-4">
          <h3 className="clm-section-title text-base">
            {t('configurations:prefix.workflowTitle')}
          </h3>
          <p className="mt-0.5 text-sm text-brand-ink/60">
            {t('configurations:prefix.workflowHint')}
          </p>
          {/* Native checkbox — HeroUI compound Checkbox was causing focus scroll / whitespace */}
          <label
            htmlFor={workflowRequiredId}
            className="mt-3 flex cursor-pointer items-start gap-2.5"
          >
            <input
              id={workflowRequiredId}
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 rounded border-brand-border accent-[var(--clm-brand)]"
              checked={!value.skipWorkflowApprovals}
              onChange={(e) =>
                set('skipWorkflowApprovals', !e.target.checked)
              }
            />
            <span className="text-sm leading-5 text-brand-ink">
              {t('configurations:prefix.workflowRequired')}
            </span>
          </label>
        </div>
      ) : null}
    </section>
  );
}

export function ModulePrefixPanel({ values }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(values);
  const { savePrefixes } = useConfigurationsMutations();
  const { canModule } = useConfigModuleAccess();
  const visible = draft.filter((row) => canModule(row.moduleId));

  useEffect(() => {
    setDraft(sortModulePrefixes(values));
  }, [values]);

  const onSave = async () => {
    if (draft.some((p) => !p.orgPrefix.trim())) {
      toastError(t('configurations:prefix.orgPrefixRequired'));
      return;
    }
    if (
      draft.some(
        (p) =>
          p.numberMode === 'sequence' && !/^0+$/.test(p.sequenceSteps),
      )
    ) {
      toastError(t('configurations:prefix.sequenceStepsZerosOnly'));
      return;
    }
    if (draft.some((p) => !sequencePadFitsNext(p))) {
      toastError(t('configurations:prefix.sequencePadTooSmall'));
      return;
    }
    try {
      await savePrefixes.mutateAsync(draft);
      toastSuccess(t('configurations:saved'));
    } catch (e) {
      toastError(
        e instanceof Error ? e.message : t('configurations:saveFailed'),
      );
    }
  };

  return (
    <div className="flex w-full flex-col gap-3">
      {visible.length === 0 ? (
        <p className="text-sm text-brand-ink/60">
          {t('configurations:prefix.noneAvailable')}
        </p>
      ) : (
        visible.map((row) => (
          <ModulePrefixSection
            key={row.id}
            value={row}
            onChange={(next) =>
              setDraft((prev) =>
                prev.map((p) => (p.id === next.id ? next : p)),
              )
            }
          />
        ))
      )}

      {visible.length > 0 ? (
        <PermissionGate permission={PERMISSIONS.EDIT_CONFIGURATIONS_PAGE}>
          <div className="flex justify-end">
            <Button
              variant="primary"
              className={umPrimaryBtnClass}
              isDisabled={savePrefixes.isPending || draft.length === 0}
              onPress={() => void onSave()}
            >
              {t('configurations:save')}
            </Button>
          </div>
        </PermissionGate>
      ) : null}
    </div>
  );
}

const PREFIX_ORDER = [
  'rfp',
  'proposals',
  'evaluation',
  'formsubmissions',
  'contracts',
];

function sortModulePrefixes(rows: ModulePrefixConfig[]): ModulePrefixConfig[] {
  const rank = new Map(PREFIX_ORDER.map((id, i) => [id, i]));
  return [...rows]
    .filter((row) => rank.has(row.moduleId))
    .sort((a, b) => {
      const d =
        (rank.get(a.moduleId) ?? 99) - (rank.get(b.moduleId) ?? 99);
      return d !== 0 ? d : a.moduleId.localeCompare(b.moduleId);
    });
}
