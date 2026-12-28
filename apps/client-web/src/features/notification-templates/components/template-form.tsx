import { useCallback, useMemo, useRef, useState } from 'react';
import { Button, Card, Input, Label } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  RichTextEditor,
  type RichTextEditorHandle,
} from '../../../components/RichTextEditor.js';
import { RequiredLabel } from '../../user-management/components/shared/field-label.js';
import { NtSelect } from './nt-select.js';
import {
  ntFieldErrorClass,
  ntFormSectionClass,
  ntInputClass,
  ntInputErrorClass,
} from '../styles/nt-styles.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import {
  variableToken,
  variableTooltip,
  chipsFromParameters,
} from '../constants.js';
import type {
  NotificationTemplateModuleGroup,
  NotificationTemplateTypePair,
} from '../api/types.js';
import {
  moduleOptionsFromGroups,
  typesForModule,
} from '../lib/type-groups.js';
import { stripHtml } from '../utils/strip-html.js';

export type TemplateFormValues = {
  name: string;
  moduleId: string;
  typeId: string;
  subject: string;
  message: string;
  triggerType: 'Automatic' | 'Manual';
};

type Props = {
  groups: NotificationTemplateModuleGroup[];
  values: TemplateFormValues;
  onChange: (values: TemplateFormValues) => void;
  errors?: Partial<Record<keyof TemplateFormValues, string>>;
  meta?: {
    createdById: string | null;
    createdByName?: string | null;
    createdAt: string;
    moduleName?: string | null;
    /** Type from template details — used on edit for display and keyword chips. */
    lockedType?: NotificationTemplateTypePair;
  };
  disabled?: boolean;
  /** When true, type select cannot be changed (edit mode). */
  typeDisabled?: boolean;
};

type FocusTarget = 'subject' | 'body' | null;

const CHIP_CLASS =
  'border-brand-border bg-brand-hover text-brand-ink/80 hover:bg-brand-border inline-flex max-w-full shrink-0 cursor-pointer items-center rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export function TemplateForm({
  groups,
  values,
  onChange,
  errors,
  meta,
  disabled,
  typeDisabled,
}: Props) {
  const { t } = useTranslation();
  const subjectRef = useRef<HTMLInputElement | null>(null);
  const bodyEditorRef = useRef<RichTextEditorHandle | null>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget>(null);
  const subjectSelRef = useRef<{ start: number; end: number } | null>(null);

  const moduleTypes = useMemo(
    () => typesForModule(groups, values.moduleId),
    [groups, values.moduleId],
  );

  const selectedType = useMemo(() => {
    if (meta?.lockedType) return meta.lockedType;
    return moduleTypes.find((x) => x.id === values.typeId);
  }, [meta?.lockedType, moduleTypes, values.typeId]);

  const chips = useMemo(
    () => chipsFromParameters(selectedType?.parameters),
    [selectedType?.parameters],
  );

  const patch = useCallback(
    (partial: Partial<TemplateFormValues>) => {
      onChange({ ...values, ...partial });
    },
    [onChange, values],
  );

  const rememberSubjectSelection = () => {
    const el = subjectRef.current;
    if (!el) return;
    subjectSelRef.current = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  };

  const insertIntoBody = (token: string) => {
    bodyEditorRef.current?.insertText(token);
    setFocusTarget('body');
  };

  const insertIntoSubject = (token: string) => {
    const current = values.subject;
    const sel = subjectSelRef.current;
    const start = sel?.start ?? current.length;
    const end = sel?.end ?? current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    const pos = start + token.length;
    patch({ subject: next });
    subjectSelRef.current = { start: pos, end: pos };
    requestAnimationFrame(() => {
      const input = subjectRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(pos, pos);
    });
    setFocusTarget('subject');
  };

  const insertToken = (key: string) => {
    const token = variableToken(key);
    if (focusTarget === 'subject') {
      insertIntoSubject(token);
      return;
    }
    insertIntoBody(token);
  };

  const createdAtLabel = formatAppDate(meta?.createdAt);

  return (
    <div className="min-w-0 max-w-full space-y-4 overflow-visible">
      <div>
        <h2 className="text-sm font-semibold">
          {t('notificationTemplates:form.emailConfiguration')}
        </h2>
        <p className="text-brand-muted text-sm">
          {t('notificationTemplates:form.composeHint')}
        </p>
      </div>

      <div className={`${ntFormSectionClass} min-w-0 max-w-full`}>
        <div className="space-y-1.5">
          <RequiredLabel>{t('notificationTemplates:form.name')}</RequiredLabel>
          <Input
            className={errors?.name ? ntInputErrorClass : ntInputClass}
            value={values.name}
            disabled={disabled}
            placeholder={t('notificationTemplates:form.namePlaceholder')}
            onChange={(e) => patch({ name: e.target.value })}
          />
          {errors?.name ? (
            <p className={ntFieldErrorClass}>{errors.name}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <RequiredLabel>{t('notificationTemplates:form.module')}</RequiredLabel>
          {typeDisabled ? (
            <p className="text-sm font-medium text-foreground">
              {meta?.moduleName?.trim() ||
                selectedType?.module?.name ||
                '—'}
            </p>
          ) : (
            <NtSelect
              value={values.moduleId}
              onChange={(moduleId) =>
                patch({ moduleId, typeId: '' })
              }
              disabled={disabled}
              error={Boolean(errors?.moduleId)}
              placeholder={t('notificationTemplates:form.modulePlaceholder')}
              options={moduleOptionsFromGroups(groups)}
            />
          )}
          {errors?.moduleId ? (
            <p className={ntFieldErrorClass}>{errors.moduleId}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <RequiredLabel>{t('notificationTemplates:form.type')}</RequiredLabel>
          {typeDisabled ? (
            <p className="text-sm font-medium text-foreground">
              {meta?.lockedType?.name?.trim() ||
                selectedType?.name?.trim() ||
                '—'}
            </p>
          ) : (
            <NtSelect
              value={values.typeId}
              onChange={(typeId) => patch({ typeId })}
              disabled={disabled || !values.moduleId}
              error={Boolean(errors?.typeId)}
              placeholder={t('notificationTemplates:form.typePlaceholder')}
              options={moduleTypes.map((type) => ({
                id: type.id,
                label: type.name,
              }))}
            />
          )}
          {errors?.typeId ? (
            <p className={ntFieldErrorClass}>{errors.typeId}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <RequiredLabel>
            {t('notificationTemplates:form.subject')}
          </RequiredLabel>
          <input
            ref={subjectRef}
            type="text"
            className={`${errors?.subject ? ntInputErrorClass : ntInputClass} w-full max-w-full`}
            value={values.subject}
            disabled={disabled}
            placeholder={t('notificationTemplates:form.subjectPlaceholder')}
            onFocus={() => setFocusTarget('subject')}
            onSelect={rememberSubjectSelection}
            onKeyUp={rememberSubjectSelection}
            onClick={rememberSubjectSelection}
            onChange={(e) => {
              patch({ subject: e.target.value });
              rememberSubjectSelection();
            }}
          />
          {errors?.subject ? (
            <p className={ntFieldErrorClass}>{errors.subject}</p>
          ) : null}
        </div>

        <div className="min-w-0 space-y-1.5">
          <RequiredLabel>{t('notificationTemplates:form.body')}</RequiredLabel>
          <div
            className={
              errors?.message
                ? 'min-w-0 max-w-full overflow-hidden rounded-lg ring-2 ring-danger'
                : 'min-w-0 max-w-full overflow-hidden rounded-lg'
            }
            onFocusCapture={() => setFocusTarget('body')}
          >
            <RichTextEditor
              ref={bodyEditorRef}
              value={values.message}
              onChange={(html) => patch({ message: html })}
              disabled={disabled}
              placeholder={t('notificationTemplates:form.body')}
              maxHeight={280}
            />
          </div>
          {errors?.message ? (
            <p className={ntFieldErrorClass}>{errors.message}</p>
          ) : null}
        </div>

        <div className="min-w-0 space-y-2">
          <Label className="text-sm font-medium">
            {t('notificationTemplates:form.keywords')}
          </Label>
          <div className="flex max-w-full flex-wrap gap-1.5 overflow-x-hidden">
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                disabled={disabled}
                className={CHIP_CLASS}
                title={variableTooltip(chip.key)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertToken(chip.key);
                }}
              >
                {variableToken(chip.key)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {meta ? (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Card>
            <Card.Content className="space-y-1 p-3">
              <p className="text-brand-muted text-xs">
                {t('notificationTemplates:form.createdBy')}
              </p>
              <p className="truncate text-sm font-medium">
                {meta.createdByName?.trim() || meta.createdById || '—'}
              </p>
            </Card.Content>
          </Card>
          <Card>
            <Card.Content className="space-y-1 p-3">
              <p className="text-brand-muted text-xs">
                {t('notificationTemplates:form.dateCreated')}
              </p>
              <p className="text-sm font-medium">{createdAtLabel}</p>
            </Card.Content>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

export function validateTemplateForm(
  values: TemplateFormValues,
  t: (key: string) => string,
  options?: { typeLocked?: boolean },
): Partial<Record<keyof TemplateFormValues, string>> {
  const errors: Partial<Record<keyof TemplateFormValues, string>> = {};
  if (!values.name.trim()) {
    errors.name = t('notificationTemplates:form.nameRequired');
  }
  if (!options?.typeLocked && !values.moduleId.trim()) {
    errors.moduleId = t('notificationTemplates:form.moduleRequired');
  }
  if (!values.typeId.trim()) {
    errors.typeId = t('notificationTemplates:form.typeRequired');
  }
  if (!values.subject.trim()) {
    errors.subject = t('notificationTemplates:form.subjectRequired');
  }
  if (!stripHtml(values.message).trim()) {
    errors.message = t('notificationTemplates:form.bodyRequired');
  }
  return errors;
}

export function TemplateFormActions({
  isEdit,
  isPending,
  onCancel,
  onSubmit,
}: {
  isEdit: boolean;
  isPending?: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap justify-between gap-2">
      <Button
        variant="outline"
        className="cursor-pointer rounded-lg"
        onPress={onCancel}
        isDisabled={isPending}
      >
        {t('notificationTemplates:cancel')}
      </Button>
      <Button
        variant="primary"
        className="cursor-pointer rounded-lg"
        onPress={onSubmit}
        isDisabled={isPending}
        isPending={isPending}
      >
        {isEdit
          ? t('notificationTemplates:saveChanges')
          : t('notificationTemplates:createTemplate')}
      </Button>
    </div>
  );
}
