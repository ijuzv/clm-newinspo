import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { addDays, format, isAfter, isBefore, isValid, parseISO, startOfDay } from 'date-fns';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Info,
} from '../features/form-builder/components/icons.js';
import {
  clampNumericInput,
  clampNumericValue,
} from '../features/form-builder/lib/clamp-numeric-input.js';
import { Input } from '../features/form-builder/ui/input.js';
import { Textarea } from '../features/form-builder/ui/textarea.js';
import { Label } from '../features/form-builder/ui/label.js';
import { Checkbox } from '../features/form-builder/ui/checkbox.js';
import { Switch } from '../features/form-builder/ui/switch.js';
import { RadioGroup, RadioGroupItem } from '../features/form-builder/ui/radio-group.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../features/form-builder/ui/select.js';
import {
  MultiSelect,
  MultiSelectContent,
  MultiSelectItem,
  MultiSelectTrigger,
  MultiSelectValue,
} from '../features/form-builder/ui/multiSelect.js';
import { Button } from '../features/form-builder/ui/button.js';
import { Calendar } from '../features/form-builder/ui/calendar.js';
import { claimOverlay } from '../lib/exclusive-overlay.js';
import { fieldChromeClass, fieldDateInputClass } from '../lib/field-styles.js';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../features/form-builder/ui/collapsible.js';
import {
  bannerGradientStyle,
  labelColorStyle,
  valueColorStyle,
} from '../features/form-builder/lib/field-colors.js';
import {
  computeFormula,
  computeTotal,
} from '../features/form-builder/lib/form-calculations.js';
import {
  getOptionItems,
  getToggleDisplayLabels,
  isToggleOn,
} from '../features/form-builder/lib/form-field-utils.js';
import {
  ACCORDION_HEADER_HEIGHT,
  accordionContentHeight,
  FIELD_DEFAULT_SIZES,
} from '../features/form-builder/lib/form-layout.js';
import { isLookupFieldType } from '../features/form-builder/lib/lookup-presets.js';
import { isPricingCriteriaEnabled } from '../features/form-builder/lib/pricing-criteria-total.js';
import type {
  BannerVariant,
  DateRangeValue,
  FormField,
  PhoneValue,
} from '../features/form-builder/lib/form-types.js';
import { cn } from '../features/form-builder/lib/utils.js';
import {
  resolveTheme,
  type ThemePreference,
} from '../lib/preferences/theme.js';
import { useProfileStore } from '../lib/profile/store.js';
import { bannerContentHtml } from './BannerTextEditor.js';
import { LookupField } from './LookupField.js';
import { RichTextEditor } from './RichTextEditor.js';
import { FieldHelpIcon } from './FieldHelpIcon.js';
import { FloatingLabelField } from './FloatingLabelField.js';
import { PhoneField } from './PhoneField.js';
import { CurrencyField } from './CurrencyField.js';
import { FileUploadField } from './FileUploadField.js';
import { SignaturePad } from './SignaturePad.js';
import { TimestampField } from './TimestampField.js';
import { EvaluationCriteriaField } from './EvaluationCriteriaField.js';
import { PricingCriteriaField } from './PricingCriteriaField.js';
export type FieldRendererMode = 'default' | 'design';

function useResolvedDark(themePref: ThemePreference) {
  const [isDark, setIsDark] = useState(
    () => resolveTheme(themePref) === 'dark',
  );

  useEffect(() => {
    const sync = () => setIsDark(resolveTheme(themePref) === 'dark');
    sync();
    if (themePref !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [themePref]);

  return isDark;
}

function FormHeaderField({
  field,
  labelStyle,
  valueStyle,
}: {
  field: FormField;
  labelStyle?: React.CSSProperties;
  valueStyle?: React.CSSProperties;
}) {
  const themePref = useProfileStore((s) => s.theme);
  const isDark = useResolvedDark(themePref);
  const logoSrc =
    (isDark ? field.darkImageUrl?.trim() : field.imageUrl?.trim()) ||
    field.imageUrl?.trim() ||
    '';
  const bannerStyle = bannerGradientStyle(field.bannerColor);

  return (
    <div
      className={cn(
        'flex h-full w-full items-center gap-4 rounded-lg border border-brand-border px-4 py-3 text-white shadow-sm',
        !bannerStyle &&
          'bg-gradient-to-r from-emerald-950/95 via-emerald-900/90 to-emerald-800/85',
      )}
      style={bannerStyle}
    >
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/25 bg-white/10">
        {logoSrc ? (
          <img src={logoSrc} alt="" className="h-full w-full object-contain p-1" />
        ) : (
          <span className="text-[10px] font-semibold uppercase tracking-wide text-white/70">
            Logo
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-base font-semibold leading-tight',
            !field.labelColor && 'text-white',
          )}
          style={labelStyle}
        >
          {field.label || 'Form header'}
        </p>
        {field.subtitle ? (
          <p
            className={cn(
              'mt-0.5 text-sm leading-snug',
              !field.valueColor && 'text-white/80',
            )}
            style={valueStyle}
          >
            {field.subtitle}
          </p>
        ) : null}
        {field.metaText ? (
          <p className="mt-1 text-xs leading-relaxed text-white/65">
            {field.metaText}
          </p>
        ) : null}
      </div>
    </div>
  );
}

const IMPLICIT_MIN_DATE_CHAIN_BY_FIELD_KEY: Record<string, string> = {
  submission_deadline: 'submission_start_date',
  evaluation_start_date: 'submission_deadline',
  expected_award_date: 'evaluation_start_date',
};

function resolveDateFromFieldKey(
  fieldKey: string | undefined,
  allFields?: FormField[],
  allValues?: Record<string, unknown>,
): Date | undefined {
  if (!fieldKey || !allFields || !allValues) return undefined;
  const srcField = allFields.find((f) => (f.fieldKey ?? f.id) === fieldKey);
  if (!srcField) return undefined;
  const raw =
    allValues[srcField.id] ??
    (srcField.fieldKey ? allValues[srcField.fieldKey] : undefined);
  if (!raw || typeof raw !== 'string') return undefined;
  const d = parseISO(raw);
  return isValid(d) ? d : undefined;
}

function hasFilledFieldKey(
  fieldKey: string,
  allFields?: FormField[],
  allValues?: Record<string, unknown>,
): boolean {
  if (!allFields || !allValues) return false;
  const srcField = allFields.find((f) => (f.fieldKey ?? f.id) === fieldKey);
  if (!srcField) return false;
  const raw =
    allValues[srcField.id] ??
    (srcField.fieldKey ? allValues[srcField.fieldKey] : undefined);
  if (raw === undefined || raw === null) return false;
  return String(raw).trim().length > 0;
}

function openNativeDatePicker(el: HTMLInputElement) {
  claimOverlay(() => {});
  if (typeof el.showPicker === 'function') {
    try {
      el.showPicker();
    } catch {
      /* unsupported / not allowed — native control still works */
    }
  }
}

interface Props {
  field: FormField;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  mode?: FieldRendererMode;
  allFields?: FormField[];
  allValues?: Record<string, unknown>;
  /** Controlled accordion open state (canvas layouts that resize the field box). */
  accordionOpen?: boolean;
  onAccordionOpenChange?: (open: boolean) => void;
  /** Inline validation message (e.g. required empty on submit). */
  error?: string;
}

const BANNER_STYLES: Record<
  BannerVariant,
  { container: string; icon: typeof Info; iconClass: string }
> = {
  info: {
    container: 'border-accent/40 bg-accent/10 text-foreground',
    icon: Info,
    iconClass: 'text-accent',
  },
  success: {
    container: 'border-[#16a34a]/40 bg-[#16a34a]/10 text-foreground',
    icon: CheckCircle2,
    iconClass: 'text-[#16a34a]',
  },
  warning: {
    container: 'border-warning/40 bg-warning/10 text-foreground',
    icon: AlertCircle,
    iconClass: 'text-warning',
  },
  error: {
    container: 'border-destructive/40 bg-destructive/10 text-foreground',
    icon: AlertCircle,
    iconClass: 'text-destructive',
  },
};

function hasPhoneValue(value: unknown): boolean {
  const v = value as PhoneValue | undefined;
  return !!v?.number?.trim();
}

function hasCurrencyValue(value: unknown, codeOnly = false): boolean {
  if (codeOnly) {
    if (typeof value === 'object' && value !== null && 'currency' in value) {
      return (
        String((value as { currency: unknown }).currency ?? '').trim().length >
        0
      );
    }
    return hasTextValue(value);
  }
  if (typeof value === 'object' && value !== null && 'amount' in value) {
    return (
      String((value as { amount: unknown }).amount ?? '').trim().length > 0
    );
  }
  return hasTextValue(value);
}

function hasTextValue(value: unknown, defaultValue?: string): boolean {
  const raw = value ?? defaultValue ?? '';
  return String(raw).trim().length > 0;
}

function computedDisplay(
  field: FormField,
  allFields?: FormField[],
  allValues?: Record<string, unknown>,
): string {
  if (!allFields || !allValues) {
    return field.type === 'formula' ? '—' : '0.00';
  }
  if (field.type === 'formula') {
    const n = computeFormula(
      field.formulaExpression ?? '',
      allValues,
      allFields,
    );
    return n === null ? '—' : String(n);
  }
  const keys = field.totalFieldKeys?.length ? field.totalFieldKeys : [];
  const n = computeTotal(keys, allValues, allFields);
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function FieldRenderer({
  field,
  value,
  onChange,
  disabled,
  mode = 'default',
  allFields,
  allValues,
  accordionOpen,
  onAccordionOpenChange,
  error,
}: Props) {
  const isDesign = mode === 'design';
  const pricingAmountLocked =
    !isDesign &&
    field.fieldKey === 'total_proposal_amount' &&
    isPricingCriteriaEnabled(allFields ?? [], allValues ?? {});
  const readOnly = disabled || field.readOnly || pricingAmountLocked;
  const labelPos = field.labelPosition ?? 'top';
  const effectivePlaceholder = field.placeholder ?? field.label;
  const useFloating = labelPos === 'floating';
  const labelStyle = labelColorStyle(field.labelColor);
  const valueStyle = valueColorStyle(field.valueColor);
  const floatingColorProps = {
    labelColor: field.labelColor,
    valueColor: field.valueColor,
  };
  // Resolve date constraint field keys → Date for calendar min/max chaining.
  // Fallback chain keeps older published templates working.
  const exclusiveMinDate = useMemo(() => {
    const minDateFromFieldKey =
      field.minDateFromFieldKey ??
      (field.fieldKey
        ? IMPLICIT_MIN_DATE_CHAIN_BY_FIELD_KEY[field.fieldKey]
        : undefined);
    return resolveDateFromFieldKey(minDateFromFieldKey, allFields, allValues);
  }, [field.minDateFromFieldKey, field.fieldKey, allFields, allValues]);

  const inclusiveMinDate = useMemo(
    () =>
      resolveDateFromFieldKey(
        field.minDateOnOrAfterFieldKey,
        allFields,
        allValues,
      ),
    [field.minDateOnOrAfterFieldKey, allFields, allValues],
  );

  const inclusiveMaxDate = useMemo(
    () =>
      resolveDateFromFieldKey(field.maxDateFromFieldKey, allFields, allValues),
    [field.maxDateFromFieldKey, allFields, allValues],
  );

  /** Kept for datetime / TimestampField exclusive-min chaining. */
  const resolvedMinDate = exclusiveMinDate;

  const minAllowedDateYmd = useMemo(() => {
    if (exclusiveMinDate) {
      return format(addDays(startOfDay(exclusiveMinDate), 1), 'yyyy-MM-dd');
    }
    if (inclusiveMinDate) {
      return format(startOfDay(inclusiveMinDate), 'yyyy-MM-dd');
    }
    return undefined;
  }, [exclusiveMinDate, inclusiveMinDate]);

  const maxAllowedDateYmd = useMemo(
    () =>
      inclusiveMaxDate
        ? format(startOfDay(inclusiveMaxDate), 'yyyy-MM-dd')
        : undefined,
    [inclusiveMaxDate],
  );

  const depsMissing =
    !isDesign &&
    (field.enabledWhenAllFilled?.some(
      (key) => !hasFilledFieldKey(key, allFields, allValues),
    ) ??
      false);
  const fieldDisabled = readOnly || depsMissing;

  const showTopLabel =
    labelPos === 'top' &&
    field.type !== 'checkbox' &&
    field.type !== 'button' &&
    field.type !== 'separator' &&
    field.type !== 'header' &&
    field.type !== 'section' &&
    field.type !== 'paragraph' &&
    field.type !== 'banner' &&
    field.type !== 'alert' &&
    field.type !== 'accordion' &&
    field.type !== 'stepper' &&
    field.type !== 'formula' &&
    field.type !== 'total' &&
    field.type !== 'api' &&
    field.type !== 'daterange';

  const labelEl = showTopLabel ? (
    <div className="flex items-center gap-1.5">
      <Label
        className={cn(
          'text-sm font-medium',
          !field.labelColor && 'text-foreground',
        )}
        style={labelStyle}
      >
        {field.label}
        {field.required && (
          <span className="ml-1 text-destructive text-red-500">*</span>
        )}
      </Label>
      {field.helpText && <FieldHelpIcon text={field.helpText} />}
    </div>
  ) : null;

  function withError(node: ReactNode) {
    return (
      <div className={cn('flex flex-col gap-1', isDesign && 'h-full min-h-0')}>
        {node}
        {error ? (
          <span className="text-xs font-normal text-red-500" role="alert">
            {error}
          </span>
        ) : null}
      </div>
    );
  }

  function wrap(content: ReactNode) {
    const shell = isDesign ? 'h-full min-h-0' : '';
    if (
      field.type === 'checkbox' ||
      field.type === 'toggle' ||
      field.type === 'button' ||
      field.type === 'terms'
    ) {
      return withError(
        <div className={cn('flex flex-col justify-center', shell)}>
          {content}
        </div>,
      );
    }
    if (labelPos === 'left') {
      return withError(
        <div className={cn('flex items-start gap-3', shell)}>
          <div className="flex min-w-[7rem] shrink-0 items-center justify-end gap-1.5 pt-2.5">
            <Label
              className="text-right text-sm font-medium"
              style={labelStyle}
            >
              {field.label}
              {field.required && (
                <span className="ml-1 text-destructive">*</span>
              )}
            </Label>
            {field.helpText && <FieldHelpIcon text={field.helpText} />}
          </div>
          <div
            className={cn(
              'min-w-0 flex-1',
              field.type === 'file' ? 'overflow-visible' : 'overflow-hidden',
            )}
          >
            {content}
          </div>
        </div>,
      );
    }
    return withError(
      <div className={cn('flex flex-col gap-1.5', shell)}>
        {labelEl}
        <div className="min-h-0 flex-1 overflow-visible">{content}</div>
      </div>,
    );
  }

  if (field.type === 'separator') {
    const showLabel =
      Boolean(field.label?.trim()) && field.label !== 'Page separator';
    return (
      <div className="flex h-full w-full items-center gap-3 px-1">
        <div className="min-w-0 flex-1 border-t border-brand-border" />
        {showLabel && (
          <>
            <span
              className={cn(
                'shrink-0 text-xs font-medium uppercase tracking-wider',
                !field.labelColor && 'text-muted-foreground',
              )}
              style={labelStyle}
            >
              {field.label}
            </span>
            <div className="min-w-0 flex-1 border-t border-brand-border" />
          </>
        )}
      </div>
    );
  }

  if (field.type === 'header') {
    return (
      <div className="flex h-full flex-col justify-center px-1">
        <h3
          className={cn(
            'text-lg font-semibold leading-tight',
            !field.labelColor && 'text-foreground',
          )}
          style={labelStyle}
        >
          {field.label}
        </h3>
        {field.subtitle && (
          <p
            className={cn(
              'mt-1 text-sm leading-snug',
              !field.valueColor && 'text-muted-foreground',
            )}
            style={valueStyle}
          >
            {field.subtitle}
          </p>
        )}
      </div>
    );
  }

  if (field.type === 'formheader') {
    return (
      <FormHeaderField
        field={field}
        labelStyle={labelStyle}
        valueStyle={valueStyle}
      />
    );
  }

  if (field.type === 'banner') {
    const variant = field.bannerVariant ?? 'info';
    const style = BANNER_STYLES[variant];
    const Icon = style.icon;
    const html = bannerContentHtml(field.label);
    return (
      <div
        className={cn(
          'flex h-full w-full items-start gap-3 rounded-lg border px-4 py-3',
          style.container,
        )}
      >
        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', style.iconClass)} />
        <div
          className={cn(
            'min-w-0 flex-1 text-sm leading-snug',
            '[&_a]:font-medium [&_a]:underline',
            '[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-4',
            '[&_strong]:font-semibold',
          )}
          style={valueStyle}
          dangerouslySetInnerHTML={{ __html: html || 'Banner message' }}
        />
      </div>
    );
  }

  if (field.type === 'alert') {
    const variant = field.bannerVariant ?? 'warning';
    const style = BANNER_STYLES[variant];
    const Icon = style.icon;
    const html = bannerContentHtml(field.label);
    return (
      <div
        className={cn(
          'flex h-full w-full items-start gap-3 rounded-md border-l-4 px-4 py-3',
          style.container,
        )}
      >
        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', style.iconClass)} />
        <div
          className={cn(
            'min-w-0 flex-1 text-sm leading-snug',
            '[&_a]:font-medium [&_a]:underline',
            '[&_strong]:font-semibold',
          )}
          style={valueStyle}
          dangerouslySetInnerHTML={{ __html: html || 'Alert message' }}
        />
      </div>
    );
  }

  if (field.type === 'section') {
    return (
      <div className="flex h-full flex-col justify-end border-b border-brand-border pb-2 px-1">
        <h4
          className={cn(
            'text-sm font-semibold uppercase tracking-wide',
            !field.labelColor && 'text-foreground',
          )}
          style={labelStyle}
        >
          {field.label || 'Section'}
        </h4>
        {field.subtitle && (
          <p
            className={cn(
              'mt-0.5 text-xs',
              !field.valueColor && 'text-muted-foreground',
            )}
            style={valueStyle}
          >
            {field.subtitle}
          </p>
        )}
      </div>
    );
  }

  if (field.type === 'stepper') {
    return (
      <div className="flex h-full items-center gap-3 border-y border-dashed border-primary/40 bg-primary/5 px-3 py-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          ●
        </span>
        <div className="min-w-0">
          <p
            className={cn(
              'text-sm font-semibold',
              !field.labelColor && 'text-foreground',
            )}
            style={labelStyle}
          >
            {field.label || 'Step'}
          </p>
          {field.subtitle && (
            <p
              className={cn(
                'text-xs',
                !field.valueColor && 'text-muted-foreground',
              )}
              style={valueStyle}
            >
              {field.subtitle}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (field.type === 'paragraph') {
    const html = bannerContentHtml(field.label);
    return (
      <div
        className={cn(
          'flex h-full w-full items-center px-1 text-sm leading-relaxed',
          !field.valueColor && 'text-muted-foreground',
          '[&_a]:underline [&_strong]:font-semibold',
        )}
        style={valueStyle}
        dangerouslySetInnerHTML={{ __html: html || 'Paragraph text' }}
      />
    );
  }

  if (field.type === 'accordion') {
    return (
      <AccordionFieldBlock
        field={field}
        labelStyle={labelStyle}
        valueStyle={valueStyle}
        open={accordionOpen}
        onOpenChange={onAccordionOpenChange}
      />
    );
  }

  if (field.type === 'api') {
    return (
      <div className="flex h-full flex-col justify-center rounded-md border border-dashed border-border bg-muted/30 px-3 py-2">
        <p className="text-xs font-medium text-muted-foreground">API field</p>
        <p className="truncate font-mono text-xs" style={valueStyle}>
          {field.apiUrl || 'Configure API URL in properties'}
        </p>
      </div>
    );
  }

  if (field.type === 'formula' || field.type === 'total') {
    const display = computedDisplay(field, allFields, allValues);
    return wrap(
      <div
        className={cn(
          'flex h-9 w-full items-center rounded-md border border-input bg-muted/40 px-3 font-mono text-sm',
          !field.valueColor && 'text-foreground',
        )}
        style={valueStyle}
      >
        {display}
      </div>,
    );
  }

  if (field.type === 'evaluationCriteria') {
    return wrap(
      <EvaluationCriteriaField
        value={value}
        onChange={onChange}
        disabled={readOnly}
      />,
    );
  }

  if (field.type === 'pricingCriteria') {
    return wrap(
      <PricingCriteriaField
        value={value}
        onChange={onChange}
        disabled={readOnly}
      />,
    );
  }

  if (isLookupFieldType(field.type)) {
    return wrap(
      <LookupField
        field={field}
        value={value}
        onChange={onChange}
        disabled={readOnly}
        valueColor={field.valueColor}
      />,
    );
  }

  if (field.type === 'toggle') {
    const raw = value ?? field.defaultValue;
    const checked = isToggleOn(raw);
    const { on: onLabel, off: offLabel } = getToggleDisplayLabels(field);

    return withError(
      <div
        className={cn(
          'flex w-full flex-wrap items-center gap-x-3 gap-y-2',
          isDesign ? 'h-full min-h-0' : 'h-auto',
        )}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 pb-0.5 items-center gap-1.5">
          <Label
            htmlFor={field.id}
            className="text-sm font-medium"
            style={labelStyle}
          >
            {field.label}
            {field.required && (
              <span className="ml-1 text-red-500">*</span>
            )}
          </Label>
          {field.helpText && <FieldHelpIcon text={field.helpText} />}
        </div>
        <div className="flex h-auto shrink-0 items-center gap-2">
          <span
            className={cn(
              'text-sm leading-none',
              !checked
                ? 'font-medium text-foreground'
                : 'text-muted-foreground',
            )}
          >
            {offLabel}
          </span>
          <Switch
            id={field.id}
            checked={checked}
            onCheckedChange={(c) => onChange(c ? 'true' : 'false')}
            disabled={readOnly}
            color={field.valueColor}
          />
          <span
            className={cn(
              'text-sm leading-none',
              checked
                ? 'font-medium text-foreground'
                : 'text-muted-foreground',
            )}
          >
            {onLabel}
          </span>
        </div>
      </div>,
    );
  }

  if (field.type === 'textarea') {
    const val = (value as string) ?? field.defaultValue ?? '';
    const input = (
      <Textarea
        value={val}
        onChange={(e) => onChange(e.target.value)}
        placeholder={
          useFloating
            ? effectivePlaceholder
            : effectivePlaceholder || field.label
        }
        disabled={readOnly}
        readOnly={!!field.readOnly}
        rows={4}
        minLength={field.minLength}
        maxLength={field.maxLength}
        className="max-h-48 min-h-[5rem] resize-none overflow-y-auto"
        style={valueStyle}
      />
    );
    if (useFloating) {
      return withError(
        <div className={cn(isDesign && 'h-full min-h-0')}>
          <FloatingLabelField
            label={field.label}
            required={field.required}
            helpText={field.helpText}
            hasValue={hasTextValue(value, field.defaultValue)}
            multiline
            {...floatingColorProps}
          >
            {input}
          </FloatingLabelField>
        </div>,
      );
    }
    return wrap(input);
  }

  if (field.type === 'richtext') {
    const val = (value as string) ?? field.defaultValue ?? '';
    if (useFloating) {
      return withError(
        <div className={cn('relative', isDesign && 'h-full min-h-0')}>
          <FloatingLabelField
            label={field.label}
            required={field.required}
            helpText={field.helpText}
            hasValue={hasTextValue(value, field.defaultValue)}
            multiline
            {...floatingColorProps}
          >
            <div
              className={cn(
                'overflow-hidden rounded-md',
                isDesign && 'h-full min-h-0',
              )}
            >
              <RichTextEditor
                value={val}
                onChange={onChange}
                disabled={readOnly}
                placeholder={effectivePlaceholder}
                showToolbar
                fillHeight={isDesign}
                maxHeight={isDesign ? undefined : 200}
              />
            </div>
          </FloatingLabelField>
        </div>,
      );
    }
    return wrap(
      <RichTextEditor
        value={val}
        onChange={onChange}
        disabled={readOnly}
        placeholder={effectivePlaceholder || field.label}
        showToolbar
        fillHeight={isDesign}
        maxHeight={isDesign ? undefined : 200}
      />,
    );
  }

  if (field.type === 'select') {
    const items = getOptionItems(field);
    const val = (value as string) ?? field.defaultValue ?? '';
    if (useFloating) {
      return withError(
        <div className={cn(isDesign && 'h-full min-h-0')}>
          <Select
            value={val}
            onValueChange={onChange}
            disabled={readOnly}
            valueColor={field.valueColor}
          >
            <FloatingLabelField
              label={field.label}
              required={field.required}
              helpText={field.helpText}
              hasValue={hasTextValue(val)}
              {...floatingColorProps}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
            </FloatingLabelField>
            <SelectContent>
              {items.map((o, index) => {
                const optValue = o.value || `__opt_${index}`;
                return (
                  <SelectItem
                    key={`${field.id}-${index}-${optValue}`}
                    value={optValue}
                  >
                    {o.label || `Option ${index + 1}`}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>,
      );
    }
    return wrap(
      <Select
        value={val}
        onValueChange={onChange}
        disabled={readOnly}
        valueColor={field.valueColor}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder={effectivePlaceholder || 'Select...'} />
        </SelectTrigger>
        <SelectContent>
          {items.map((o, index) => {
            const optValue = o.value || `__opt_${index}`;
            return (
              <SelectItem
                key={`${field.id}-${index}-${optValue}`}
                value={optValue}
              >
                {o.label || `Option ${index + 1}`}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>,
    );
  }

  if (field.type === 'multiselect') {
    const items = getOptionItems(field);
    const arr = Array.isArray(value) ? (value as string[]) : [];
    if (useFloating) {
      return withError(
        <div className={cn(isDesign && 'h-full min-h-0')}>
          <MultiSelect
            value={arr}
            onValueChange={onChange}
            disabled={readOnly}
            valueColor={field.valueColor}
          >
            <FloatingLabelField
              label={field.label}
              required={field.required}
              helpText={field.helpText}
              hasValue={arr.length > 0}
              {...floatingColorProps}
            >
              <MultiSelectTrigger className="w-full">
                <MultiSelectValue
                  placeholder={effectivePlaceholder || 'Select...'}
                />
              </MultiSelectTrigger>
            </FloatingLabelField>
            <MultiSelectContent>
              {items.map((o, index) => {
                const optValue = o.value || `__opt_${index}`;
                return (
                  <MultiSelectItem
                    key={`${field.id}-${index}-${optValue}`}
                    value={optValue}
                  >
                    {o.label || `Option ${index + 1}`}
                  </MultiSelectItem>
                );
              })}
            </MultiSelectContent>
          </MultiSelect>
        </div>,
      );
    }
    return wrap(
      <MultiSelect
        value={arr}
        onValueChange={onChange}
        disabled={readOnly}
        valueColor={field.valueColor}
      >
        <MultiSelectTrigger className="w-full">
          <MultiSelectValue placeholder={effectivePlaceholder || 'Select...'} />
        </MultiSelectTrigger>
        <MultiSelectContent>
          {items.map((o, index) => {
            const optValue = o.value || `__opt_${index}`;
            return (
              <MultiSelectItem
                key={`${field.id}-${index}-${optValue}`}
                value={optValue}
              >
                {o.label || `Option ${index + 1}`}
              </MultiSelectItem>
            );
          })}
        </MultiSelectContent>
      </MultiSelect>,
    );
  }

  if (field.type === 'radio') {
    const items = getOptionItems(field);
    const horizontal = field.optionLayout === 'horizontal';
    const selected =
      typeof value === 'string' && value.length > 0
        ? value
        : field.defaultValue && field.defaultValue.length > 0
          ? field.defaultValue
          : undefined;
    return wrap(
      <RadioGroup
        value={selected}
        onValueChange={onChange}
        disabled={readOnly}
        name={field.id}
        className={cn(
          horizontal
            ? 'flex flex-row flex-wrap items-center gap-x-6 gap-y-2'
            : 'flex flex-col gap-2',
        )}
      >
        {items.map((o, index) => {
          const optValue = o.value || `__opt_${index}`;
          const optId = `${field.id}-${index}-${optValue}`;
          return (
            <label
              key={optId}
              htmlFor={optId}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-sm font-normal leading-none"
            >
              <RadioGroupItem
                id={optId}
                value={optValue}
                accentColor={field.valueColor}
              />
              {o.label || `Option ${index + 1}`}
            </label>
          );
        })}
      </RadioGroup>,
    );
  }

  if (field.type === 'multicheckbox') {
    const arr = Array.isArray(value) ? (value as string[]) : [];
    const items = getOptionItems(field);
    const horizontal = field.optionLayout === 'horizontal';
    const toggle = (v: string) => {
      const next = arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
      onChange(next);
    };
    return wrap(
      <div
        className={cn(
          horizontal
            ? 'flex flex-row flex-wrap items-center gap-x-6 gap-y-2'
            : 'flex flex-col gap-2',
        )}
      >
        {items.map((o, index) => {
          const optValue = o.value || `__opt_${index}`;
          const optId = `${field.id}-${index}-${optValue}`;
          return (
            <div key={optId} className="flex shrink-0 items-center gap-2">
              <Checkbox
                id={optId}
                checked={arr.includes(optValue)}
                onCheckedChange={() => toggle(optValue)}
                disabled={readOnly}
                accentColor={field.valueColor}
              />
              <Label htmlFor={optId} className="text-sm font-normal">
                {o.label || `Option ${index + 1}`}
              </Label>
            </div>
          );
        })}
      </div>,
    );
  }

  if (field.type === 'checkbox') {
    return withError(
      <div className="flex h-full flex-col justify-center gap-1">
        <div className="flex items-start gap-2">
          <Checkbox
            checked={!!value}
            onCheckedChange={(c) => onChange(!!c)}
            disabled={readOnly}
            id={field.id}
            accentColor={field.valueColor}
          />
          <div className="flex items-center gap-1.5">
            <Label
              htmlFor={field.id}
              className="text-sm font-medium"
              style={labelStyle}
            >
              {field.required && (
                <span className="mr-1 text-destructive text-red-500">*</span>
              )}
              {labelPos === 'placeholder'
                ? field.placeholder || field.label
                : field.label}
            </Label>
            {field.helpText && <FieldHelpIcon text={field.helpText} />}
          </div>
        </div>
      </div>,
    );
  }

  if (field.type === 'terms') {
    return withError(
      <div className="flex h-full flex-col rounded-md border border-border bg-muted/30 p-3">
        <div className="mb-2 max-h-28 flex-1 overflow-y-auto whitespace-pre-wrap text-xs text-muted-foreground">
          {field.termsText ||
            'Please read and accept the terms and conditions.'}
        </div>
        <div className="flex items-start gap-2">
          <Checkbox
            id={field.id}
            checked={!!value}
            onCheckedChange={(c) => onChange(!!c)}
            disabled={readOnly}
            className="mt-0.5"
          />
          <div className="flex items-start gap-1.5">
            <Label
              htmlFor={field.id}
              className="text-sm font-medium leading-snug"
              style={labelStyle}
            >
              {field.label || 'I agree to the terms and conditions'}
              {field.required && (
                <span className="ml-1 text-destructive text-red-500">*</span>
              )}
            </Label>
            {field.helpText && (
              <FieldHelpIcon text={field.helpText} className="mt-0.5" />
            )}
          </div>
        </div>
      </div>,
    );
  }

  if (field.type === 'file') {
    const isMsa =
      field.fieldKey === 'msa_document' || field.id === 'def-msa-document';
    return wrap(
      <FileUploadField
        fieldId={field.id}
        folder={field.label?.trim() || field.fieldKey?.trim() || field.id}
        value={value}
        onChange={onChange}
        accept={field.accept}
        multiple={isMsa ? false : field.multiple}
        maxSizeMB={field.maxSizeMB}
        pdfOnly={isMsa}
        disabled={readOnly}
      />,
    );
  }

  if (field.type === 'signature') {
    return wrap(
      <SignaturePad
        value={(value as string) ?? ''}
        onChange={onChange}
        disabled={readOnly}
        designMode={isDesign}
        className="h-full"
      />,
    );
  }

  if (field.type === 'phone') {
    const phone = (
      <PhoneField
        value={value as PhoneValue | undefined}
        onChange={onChange}
        defaultIso={field.defaultCountryIso ?? 'US'}
        disabled={readOnly}
        placeholder={effectivePlaceholder || 'Phone number'}
        valueColor={field.valueColor}
        max={field.max}
      />
    );
    if (useFloating) {
      return withError(
        <div className={cn(isDesign && 'h-full min-h-0')}>
          <FloatingLabelField
            label={field.label}
            required={field.required}
            helpText={field.helpText}
            hasValue={hasPhoneValue(value)}
            {...floatingColorProps}
          >
            <div className="w-full">{phone}</div>
          </FloatingLabelField>
        </div>,
      );
    }
    return wrap(phone);
  }

  if (field.type === 'currency') {
    const codeOnly = field.currencyCodeOnly === true;
    const currency = (
      <CurrencyField
        value={value}
        onChange={onChange}
        defaultCode={field.currencyCode ?? 'USD'}
        disabled={readOnly}
        placeholder={effectivePlaceholder || '0.00'}
        valueColor={field.valueColor}
        min={field.min}
        max={field.max}
        step={field.step ?? 0.01}
        codeOnly={codeOnly}
        lockCode={field.lockCurrency}
        className={codeOnly ? 'w-full' : undefined}
      />
    );
    if (useFloating) {
      return withError(
        <div className={cn(isDesign && 'h-full min-h-0')}>
          <FloatingLabelField
            label={field.label}
            required={field.required}
            helpText={field.helpText}
            hasValue={hasCurrencyValue(value, codeOnly)}
            {...floatingColorProps}
          >
            <div className="w-full">{currency}</div>
          </FloatingLabelField>
        </div>,
      );
    }
    return wrap(currency);
  }

  if (field.type === 'timestamp' || field.type === 'datetime') {
    return wrap(
      <TimestampField
        value={(value as string) ?? field.defaultValue}
        onChange={onChange}
        formatPattern={field.timestampFormat}
        disabled={readOnly}
        valueColor={field.valueColor}
        minDate={resolvedMinDate}
      />,
    );
  }

  if (field.type === 'button') {
    return (
      <Button
        type="button"
        variant={field.variant ?? 'default'}
        disabled={isDesign || readOnly}
        className="h-10 min-w-[6rem] w-auto px-6"
        style={valueStyle}
        onClick={(e) => isDesign && e.preventDefault()}
      >
        {field.label || 'Button'}
      </Button>
    );
  }

  if (field.type === 'daterange') {
    return wrap(
      <DateRangeField
        field={field}
        value={value}
        onChange={onChange}
        disabled={readOnly}
        valueColor={field.valueColor}
      />,
    );
  }

  if (field.type === 'date') {
    const raw = (value as string) ?? field.defaultValue ?? '';
    const parsed = raw ? parseISO(raw) : undefined;
    const selected = parsed && isValid(parsed) ? parsed : undefined;

    return wrap(
      <Calendar
        mode="single"
        selected={selected}
        onSelect={(d) => {
          if (fieldDisabled) return;
          if (!d) {
            onChange('');
            return;
          }
          const day = startOfDay(d);
          if (exclusiveMinDate && !isAfter(day, startOfDay(exclusiveMinDate))) {
            return;
          }
          if (inclusiveMinDate && isBefore(day, startOfDay(inclusiveMinDate))) {
            return;
          }
          if (inclusiveMaxDate && isAfter(day, startOfDay(inclusiveMaxDate))) {
            return;
          }
          onChange(format(d, 'yyyy-MM-dd'));
        }}
        disabled={fieldDisabled}
        className={`h-10 w-full cursor-pointer rounded-lg border border-brand-border bg-clm-surface px-3.5 shadow-sm outline-none transition-all duration-200 ${fieldChromeClass}`}
        min={minAllowedDateYmd}
        max={maxAllowedDateYmd}
        initialFocus
        onClick={(e) => {
          if (fieldDisabled) return;
          openNativeDatePicker(e.currentTarget);
        }}
      />,
    );
  }

  const inputType =
    field.type === 'number' || field.type === 'percentage'
      ? 'number'
      : field.type === 'email'
        ? 'email'
        : field.type === 'url'
          ? 'url'
          : 'text';

  const val = (value as string | number) ?? field.defaultValue ?? '';
  const maxDigits = field.max;
  const percentageValueMax = field.type === 'percentage' ? 100 : undefined;
  const numericStep =
    field.step ?? (field.type === 'percentage' ? 0.1 : undefined);
  const input = (
    <div className={field.type === 'percentage' ? 'relative w-full' : 'w-full'}>
      <Input
        type={inputType}
        value={val}
        onChange={(e) => {
          if (inputType !== 'number') {
            onChange(e.target.value);
            return;
          }
          let next = clampNumericInput(e.target.value, maxDigits);
          if (percentageValueMax != null) {
            next = clampNumericValue(next, percentageValueMax);
          }
          onChange(next);
        }}
        placeholder={effectivePlaceholder ?? ''}
        disabled={readOnly}
        readOnly={!!field.readOnly}
        minLength={field.minLength}
        maxLength={field.maxLength}
        min={field.type === 'percentage' ? 0 : undefined}
        max={percentageValueMax}
        step={numericStep}
        className={cn('w-full', field.type === 'percentage' && 'pr-8')}
        style={valueStyle}
      />
      {field.type === 'percentage' && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          %
        </span>
      )}
    </div>
  );

  if (useFloating) {
    return withError(
      <div className={cn(isDesign && 'h-full min-h-0')}>
        <FloatingLabelField
          label={field.label}
          required={field.required}
          helpText={field.helpText}
          hasValue={hasTextValue(value, field.defaultValue)}
          {...floatingColorProps}
        >
          {input}
        </FloatingLabelField>
      </div>,
    );
  }

  return wrap(input);
}

function AccordionFieldBlock({
  field,
  labelStyle,
  valueStyle,
  open: controlledOpen,
  onOpenChange,
}: {
  field: FormField;
  labelStyle?: React.CSSProperties;
  valueStyle?: React.CSSProperties;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  function handleOpenChange(next: boolean) {
    if (!isControlled) setInternalOpen(next);
    onOpenChange?.(next);
  }

  const totalHeight = field.height ?? FIELD_DEFAULT_SIZES.accordion.height;
  const contentHeight = accordionContentHeight(field);

  const body = field.subtitle?.trim() ? (
    <p
      className={cn(
        'whitespace-pre-wrap',
        !field.valueColor && 'text-muted-foreground',
      )}
    >
      {field.subtitle}
    </p>
  ) : (
    <p className="italic text-muted-foreground">
      Add body text in field properties.
    </p>
  );

  return (
    <Collapsible
      open={open}
      onOpenChange={handleOpenChange}
      className="flex w-full flex-col overflow-hidden rounded-md border border-border bg-muted/20"
      style={{ height: open ? totalHeight : ACCORDION_HEADER_HEIGHT }}
    >
      <CollapsibleTrigger
        type="button"
        className="flex h-[42px] shrink-0 items-center justify-between gap-2 px-3 text-left text-sm font-medium transition-colors hover:bg-muted/40"
        style={labelStyle}
      >
        <span className="min-w-0 flex-1 truncate">
          {field.label || 'Accordion section'}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
            open && 'rotate-180',
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="min-h-0 flex-1 overflow-hidden data-[state=closed]:hidden">
        <div
          className="overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 pb-3 text-sm leading-relaxed"
          style={{
            ...valueStyle,
            height: contentHeight,
            maxHeight: contentHeight,
          }}
        >
          {body}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function DateRangeField({
  field,
  value,
  onChange,
  disabled,
  valueColor,
}: {
  field: FormField;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  valueColor?: string;
}) {
  const range = (value as DateRangeValue | undefined) ?? {};
  const customValue = valueColorStyle(valueColor);
  const labelStyle = labelColorStyle(field.labelColor);
  const startLabel = field.startLabel?.trim() || 'Start date';
  const endLabel = field.endLabel?.trim() || 'End date';

  function pick(part: 'from' | 'to', date?: Date) {
    const iso = date ? format(date, 'yyyy-MM-dd') : '';
    if (part === 'from') {
      const next = { ...range, from: iso };
      if (iso && next.to && next.to <= iso) {
        next.to = '';
      }
      onChange(next);
      return;
    }
    onChange({ ...range, to: iso });
  }

  function openPicker(el: HTMLInputElement) {
    claimOverlay(() => {});
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
      } catch {
        /* unsupported / not allowed — native control still works */
      }
    }
  }

  const calendarClass = `h-10 ${fieldDateInputClass}`;

  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-4">
      {(['from', 'to'] as const).map((part) => {
        const iso = range[part];
        const parsed = iso ? parseISO(iso) : undefined;
        const selected = parsed && isValid(parsed) ? parsed : undefined;
        const partLabel = part === 'from' ? startLabel : endLabel;
        const min =
          part === 'to' && range.from
            ? format(addDays(parseISO(range.from), 1), 'yyyy-MM-dd')
            : undefined;

        return (
          <div key={part} className="grid min-w-0 gap-1.5">
            <Label
              className={cn(
                'text-sm font-medium',
                !field.labelColor && 'text-foreground',
              )}
              style={labelStyle}
            >
              {partLabel}
              {field.required && (
                <span className="ml-1 text-destructive text-red-500">*</span>
              )}
            </Label>
            <div className="min-w-0" style={customValue}>
              <Calendar
                mode="single"
                selected={selected}
                onSelect={(d) => pick(part, d)}
                disabled={disabled}
                min={min}
                className={calendarClass}
                onClick={(e) => {
                  if (disabled) return;
                  openPicker(e.currentTarget);
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
