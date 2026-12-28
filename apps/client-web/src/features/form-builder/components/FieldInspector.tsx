import { useTranslation } from '@clm/language';
import { Button } from '../ui/button.js';
import { Input } from '../ui/input.js';
import { Label } from '../ui/label.js';
import { Textarea } from '../ui/textarea.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select.js';
import { Separator } from '../ui/separator.js';
import {
  DATE_FORMAT_OPTIONS,
  TIMESTAMP_FORMAT_OPTIONS,
  ensureUniqueFieldKey,
  getFieldPayloadKey,
  getOptionItems,
  getToggleDisplayLabels,
  getToggleLabels,
  slugifyFieldKey,
  toggleOptionItems,
} from '../lib/form-field-utils.js';
import { COUNTRY_CODES } from '../lib/country-codes.js';
import { CURRENCY_CODES } from '../lib/currency-codes.js';
import {
  CANVAS_DEFAULT_WIDTH,
  colSpanLabel,
  FIELD_DEFAULT_SIZES,
  getColumnCount,
  getLayoutMode,
  patchColSpan,
  resolveFieldColSpan,
} from '../lib/form-layout.js';
import {
  isDecorativeField,
  type ButtonAction,
  type BannerVariant,
  type ButtonVariant,
  type ColSpan,
  type FieldAlign,
  type FieldOptionItem,
  type FormField,
  type FormSettings,
  type LabelPosition,
} from '../lib/form-types.js';
import { BannerTextEditor } from '../../../components/BannerTextEditor.js';
import { FieldColorPicker } from '../../../components/FieldColorPicker.js';
import { FieldRulesEditor } from './FieldRulesEditor.js';
import { MaxSizeMbInput } from './max-size-mb-input.js';
import {
  FILE_ACCEPT_OPTIONS,
  formatFileAccept,
  parseFileAcceptValues,
} from '../lib/file-accept-options.js';
import { isLookupFieldType } from '../lib/lookup-presets.js';
import {
  MultiSelect,
  MultiSelectContent,
  MultiSelectItem,
  MultiSelectTrigger,
  MultiSelectValue,
} from '../ui/multiSelect.js';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.js';
import { KeyRound, Plus, Trash2, Wand2, X } from './icons.js';
import { cn } from '../lib/utils.js';

const BUTTON_ACTIONS: { value: ButtonAction; label: string }[] = [
  { value: 'submit', label: 'Submit form' },
  { value: 'save', label: 'Save progress' },
  { value: 'draft', label: 'Save draft' },
  { value: 'cancel', label: 'Cancel' },
  { value: 'back', label: 'Back' },
  { value: 'reset', label: 'Reset / Clear' },
];

const BUTTON_VARIANTS: { value: ButtonVariant; label: string }[] = [
  { value: 'default', label: 'Primary (navy)' },
  { value: 'accent', label: 'Accent (gradient)' },
  { value: 'success', label: 'Success (green)' },
  { value: 'info', label: 'Info (blue)' },
  { value: 'warning', label: 'Warning (amber)' },
  { value: 'destructive', label: 'Destructive (red)' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'outline', label: 'Outline' },
  { value: 'ghost', label: 'Ghost' },
  { value: 'link', label: 'Link' },
];

const LABEL_POSITIONS: { value: LabelPosition; label: string; hint: string }[] =
  [
    // {
    //   value: "floating",
    //   label: "Floating",
    //   hint: "Label sits inside the field and animates to the top-left on focus or when filled",
    // },
    { value: 'top', label: 'Top', hint: 'Label above the input' },
    // { value: "left", label: "Left", hint: "Label aligned to the left" },
    // {
    //   value: "placeholder",
    //   label: "Placeholder",
    //   hint: "Hide label — shown as placeholder text instead",
    // },
  ];

const BANNER_VARIANTS: { value: BannerVariant; label: string }[] = [
  { value: 'info', label: 'Info (blue)' },
  { value: 'success', label: 'Success (green)' },
  { value: 'warning', label: 'Warning (amber)' },
  { value: 'error', label: 'Error (red)' },
];

interface FieldInspectorProps {
  field: FormField | null;
  allFields: FormField[];
  settings: FormSettings;
  onUpdate: (id: string, patch: Partial<FormField>) => void;
  onRemove: (id: string) => void;
  onDeselect: () => void;
  /** When true, parent panel handles scrolling (sidebar layout). */
  embedded?: boolean;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}

function OptionItemsEditor({
  items,
  onChange,
}: {
  items: FieldOptionItem[];
  onChange: (items: FieldOptionItem[]) => void;
}) {
  const updateAt = (index: number, patch: Partial<FieldOptionItem>) => {
    onChange(
      items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  };

  const addOption = () => {
    const n = items.length + 1;
    onChange([...items, { label: `Option ${n}`, value: `option_${n}` }]);
  };

  return (
    <div className="space-y-2">
      <Label className="text-xs">Choices</Label>

      {items.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">
          No options yet. Add a label and value for each choice.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item, index) => (
            <div
              key={index}
              className="rounded-lg border border-brand-border bg-brand-hover/40 p-2"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium text-muted-foreground">
                  Option {index + 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                  aria-label={`Remove option ${index + 1}`}
                  onClick={() =>
                    onChange(items.filter((_, i) => i !== index))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="space-y-1.5">
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">
                    Label
                  </span>
                  <Input
                    className="!h-8 !rounded-md !px-2.5 text-xs"
                    value={item.label}
                    placeholder="Display text"
                    onChange={(e) =>
                      updateAt(index, { label: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">
                    Value
                  </span>
                  <Input
                    className="!h-8 !rounded-md !px-2.5 text-xs"
                    value={item.value}
                    placeholder="Backend key"
                    onChange={(e) =>
                      updateAt(index, { value: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 w-full text-[11px]"
        onClick={addOption}
      >
        <Plus className="mr-1 h-3 w-3" />
        Add option
      </Button>
    </div>
  );
}

export function FieldInspector({
  field,
  allFields,
  settings,
  onUpdate,
  onRemove,
  onDeselect,
  embedded = false,
}: FieldInspectorProps) {
  const { t } = useTranslation();

  if (!field) {
    return (
      <div
        className={cn(
          'mt-2 flex flex-col items-center justify-center rounded-lg border border-dashed border-brand-border bg-brand-hover/50 p-6 text-center',
          embedded ? 'min-h-[10rem]' : 'h-full rounded-2xl p-8',
        )}
      >
        <p className="text-sm font-medium text-foreground">
          {t('formBuilder:noFieldSelected')}
        </p>
        <p className="mt-1 max-w-[12rem] text-xs text-muted-foreground">
          {t('formBuilder:fieldProperties')}
        </p>
      </div>
    );
  }

  const selectedField = field;
  const payloadKey = getFieldPayloadKey(selectedField);
  const size = FIELD_DEFAULT_SIZES[selectedField.type];
  const isFreeLayout = getLayoutMode(settings, allFields) === 'free';
  const decorative = isDecorativeField(selectedField.type);

  function autoKey() {
    const key = ensureUniqueFieldKey(
      slugifyFieldKey(selectedField.label),
      allFields,
      selectedField.id,
    );
    onUpdate(selectedField.id, { fieldKey: key });
  }

  return (
    <div
      className={cn(
        'flex flex-col',
        embedded
          ? 'min-h-0'
          : 'h-full rounded-2xl border border-border bg-card shadow-card',
      )}
    >
      {!embedded && (
        <div className="border-b border-border px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">
                {t('formBuilder:fieldProperties')}
              </h3>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={onDeselect}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <div
        className={cn(
          'space-y-4',
          embedded ? '' : 'min-h-0 flex-1 overflow-y-auto p-4',
        )}
      >
        {!decorative && field.type !== 'button' && (
          <Section title={t('formBuilder:sections.backendMapping')}>
            <div className="space-y-1.5">
              <Label className="text-xs">{t('formBuilder:labels.fieldKey')}</Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    className="pl-8 font-mono text-xs !h-8"
                    value={field.fieldKey ?? ''}
                    placeholder={field.id}
                    disabled={!!field.locked}
                    onChange={(e) =>
                      onUpdate(field.id, { fieldKey: e.target.value })
                    }
                  />
                </div>
                <Button
                  type="button"
                  className="!h-8 !w-8"
                  variant="outline"
                  size="icon"
                  title={t('formBuilder:labels.autoKey')}
                  disabled={!!field.locked}
                  onClick={autoKey}
                >
                  <Wand2 className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t('formBuilder:labels.submittedAs')}{' '}
                <code className="rounded bg-muted px-1 py-0.5">
                  {payloadKey}
                </code>
              </p>
            </div>
          </Section>
        )}

        <Separator />

        <Section title={t('formBuilder:sections.display')}>
          {field.type === 'banner' || field.type === 'alert' ? (
            <div className="space-y-1.5">
              <Label className="text-xs">Message</Label>
              <BannerTextEditor
                className='!text-xs'
                value={field.label}
                onChange={(html) => onUpdate(field.id, { label: html })}
                placeholder={
                  field.type === 'alert'
                    ? 'Alert message for users.'
                    : 'Important information for users.'
                }
              />
              <p className="text-[11px] text-muted-foreground">
                Use the toolbar for bold, italic, links, and lists.
              </p>
            </div>
          ) : field.type === 'paragraph' ? (
            <div className="space-y-1.5">
              <Label className="text-xs">Paragraph text</Label>
              <BannerTextEditor
                value={field.label}
                onChange={(html) => onUpdate(field.id, { label: html })}
                placeholder="Body text shown on the form."
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs">
                {field.type === 'button'
                  ? 'Caption'
                  : field.type === 'header' ||
                    field.type === 'section' ||
                    field.type === 'formheader'
                    ? 'Title'
                    : field.type === 'separator'
                      ? 'Optional label (center)'
                      : 'Label'}
              </Label>
              <Input
                value={field.label}
                className="!h-8 text-xs"
                onChange={(e) => onUpdate(field.id, { label: e.target.value })}
                placeholder={
                  field.type === 'formheader'
                    ? 'Company or app name'
                    : field.type === 'header' || field.type === 'section'
                      ? 'Section title'
                      : field.type === 'button'
                        ? 'Button caption'
                        : field.type === 'separator'
                          ? 'Optional label'
                          : 'Field label'
                }
              />
            </div>
          )}

          {(field.type === 'header' ||
            field.type === 'section' ||
            field.type === 'formheader') && (
              <div className="space-y-1.5">
                <Label className="text-xs">Subtitle</Label>
                <Input
                  value={field.subtitle ?? ''}
                  className="!h-8 text-xs"
                  onChange={(e) =>
                    onUpdate(field.id, { subtitle: e.target.value })
                  }
                  placeholder="Optional section description"
                />
              </div>
            )}

          {field.type === 'formheader' && (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs">Light logo URL</Label>
                <Input
                  value={field.imageUrl ?? ''}
                  className="!h-8 text-xs"
                  onChange={(e) =>
                    onUpdate(field.id, { imageUrl: e.target.value })
                  }
                  placeholder="https://…/logo-light.png"
                />
                <p className="text-[11px] text-muted-foreground">
                  Shown in light theme (and PDF / print).
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Dark logo URL</Label>
                <Input
                  value={field.darkImageUrl ?? ''}
                  className="!h-8 text-xs"
                  onChange={(e) =>
                    onUpdate(field.id, { darkImageUrl: e.target.value })
                  }
                  placeholder="https://…/logo-dark.png"
                />
                <p className="text-[11px] text-muted-foreground">
                  Shown in dark theme; falls back to light logo if empty.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Contact / meta line</Label>
                <Input
                  className='!h-8 text-xs'
                  value={field.metaText ?? ''}
                  onChange={(e) =>
                    onUpdate(field.id, { metaText: e.target.value })
                  }
                  placeholder="Address · Phone · Email · Website"
                />
              </div>
            </>
          )}

          {field.type === 'accordion' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Body content</Label>
              <Textarea
                rows={5}
                value={field.subtitle ?? ''}
                onChange={(e) =>
                  onUpdate(field.id, { subtitle: e.target.value })
                }
                placeholder="Content shown when the accordion is expanded."
                className="resize-y text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                Long content scrolls inside the accordion area when expanded.
              </p>
            </div>
          )}

          {field.type === 'stepper' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Step description</Label>
              <Input
                value={field.subtitle ?? ''}
                className="!h-8 text-xs"
                onChange={(e) =>
                  onUpdate(field.id, { subtitle: e.target.value })
                }
                placeholder="Optional helper text shown on this step"
              />
              <p className="text-[11px] text-muted-foreground">
                Use Form settings → Stepper navigation. Fields after this marker
                belong to this step.
              </p>
            </div>
          )}

          {(field.type === 'banner' || field.type === 'alert') && (
            <div className="space-y-1.5">
              <Label className="text-xs">
                {field.type === 'alert' ? 'Alert style' : 'Banner style'}
              </Label>
              <Select
                value={field.bannerVariant ?? 'info'}
                onValueChange={(v) =>
                  onUpdate(field.id, { bannerVariant: v as BannerVariant })
                }
              >
                <SelectTrigger className='!h-8'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BANNER_VARIANTS.map((v) => (
                    <SelectItem key={v.value} value={v.value} className='text-xs'>
                      {t(`formBuilder:bannerVariants.${v.value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {!decorative &&
            field.type !== 'terms' &&
            field.type !== 'toggle' && (
              <div className="space-y-1.5">
                <Label className="text-xs">Label position</Label>
                <Select
                  value={field.labelPosition ?? 'top'}
                  onValueChange={(v) =>
                    onUpdate(field.id, { labelPosition: v as LabelPosition })
                  }
                >
                  <SelectTrigger className='text-xs !h-8'>
                    <SelectValue
                      displayValue={t(
                        `formBuilder:labelPositions.${field.labelPosition ?? 'top'}`,
                      )}
                    />
                  </SelectTrigger>
                  <SelectContent className="bg-clm-surface">
                    {LABEL_POSITIONS.map((p) => (
                      <SelectItem key={p.value} value={p.value} className='text-xs'>
                        {t(`formBuilder:labelPositions.${p.value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {t(
                    `formBuilder:labelPositions.${field.labelPosition ?? 'top'}Hint`,
                  )}
                </p>
              </div>
            )}

          {!decorative &&
            field.type !== 'checkbox' &&
            field.type !== 'toggle' &&
            field.type !== 'terms' &&
            field.type !== 'multicheckbox' &&
            field.type !== 'radio' &&
            field.type !== 'file' &&
            field.type !== 'button' && (
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {field.labelPosition === 'placeholder'
                    ? 'Placeholder override'
                    : 'Placeholder'}
                </Label>
                <Input
                  value={field.placeholder ?? field.label}
                  className="!h-8 text-xs"
                  onChange={(e) =>
                    onUpdate(field.id, { placeholder: e.target.value })
                  }
                  placeholder="Optional hint text"
                />
              </div>
            )}

          {!decorative && field.type !== 'button' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Help text</Label>
              <Input
                value={field.helpText ?? ''}
                className="!h-8 text-xs"
                onChange={(e) =>
                  onUpdate(field.id, { helpText: e.target.value })
                }
                placeholder="Shown on help icon hover (below icon)"
              />
            </div>
          )}

          {!decorative &&
            field.type !== 'button' &&
            field.type !== 'terms' &&
            !field.readOnlyLocked &&
            (field.type === 'toggle' || field.type === 'checkbox' ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Default value</Label>
                <Select
                  value={
                    field.defaultValue === 'true' ||
                      field.defaultValue === '1' ||
                      field.defaultValue === 'yes' ||
                      field.defaultValue === 'on'
                      ? 'true'
                      : 'false'
                  }
                  onValueChange={(v) =>
                    onUpdate(field.id, {
                      defaultValue: v === 'true' ? 'true' : 'false',
                    })
                  }
                >
                  <SelectTrigger className='text-xs !h-8'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-clm-surface">
                    <SelectItem value="true" className='text-xs'>
                      {field.type === 'toggle'
                        ? getToggleDisplayLabels(field).on
                        : 'Checked'}
                    </SelectItem>
                    <SelectItem value="false" className='text-xs'>
                      {field.type === 'toggle'
                        ? getToggleDisplayLabels(field).off
                        : 'Unchecked'}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-xs">Default value</Label>
                <Input
                  className="!h-8 text-xs"
                  placeholder="Default value"
                  value={field.defaultValue ?? ''}
                  onChange={(e) =>
                    onUpdate(field.id, { defaultValue: e.target.value })
                  }
                />
              </div>
            ))}
        </Section>

        <Separator />

        <Section title={t('formBuilder:sections.colors')}>
          {field.type === 'formheader' && (
            <FieldColorPicker
              title="Header banner color"
              value={field.bannerColor}
              onChange={(c) => onUpdate(field.id, { bannerColor: c })}
            />
          )}
          {field.type !== 'banner' && field.type !== 'button' && (
            <FieldColorPicker
              title={
                field.type === 'header' || field.type === 'formheader'
                  ? 'Title color'
                  : field.type === 'separator'
                    ? 'Center label color'
                    : 'Label color'
              }
              value={field.labelColor}
              onChange={(c) => onUpdate(field.id, { labelColor: c })}
            />
          )}
          {(field.type === 'button' ||
            field.type === 'banner' ||
            (field.type !== 'terms' &&
              field.type !== 'signature' &&
              field.type !== 'file' &&
              field.type !== 'separator')) && (
              <FieldColorPicker
                title={
                  field.type === 'header' || field.type === 'formheader'
                    ? 'Subtitle color'
                    : field.type === 'banner'
                      ? 'Message text color'
                      : field.type === 'button'
                        ? 'Button text color'
                        : field.type === 'checkbox' ||
                          field.type === 'multicheckbox' ||
                          field.type === 'radio' ||
                          field.type === 'select' ||
                          field.type === 'multiselect' ||
                          isLookupFieldType(field.type)
                          ? 'Selected control color'
                          : 'Value / input text color'
                }
                value={field.valueColor}
                onChange={(c) => onUpdate(field.id, { valueColor: c })}
              />
            )}
        </Section>

        {(field.type === 'toggle' ||
          field.type === 'select' ||
          field.type === 'radio' ||
          field.type === 'multicheckbox' ||
          field.type === 'multiselect') && (
            <>
              <Separator />
              <Section title={t('formBuilder:sections.options')}>
                {field.type === 'toggle' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Left option (off)</Label>
                      <Input
                        className='!h-8 text-xs'
                        value={getToggleLabels(field).off}
                        onChange={(e) =>
                          onUpdate(field.id, {
                            optionItems: toggleOptionItems(
                              getToggleLabels(field).on,
                              e.target.value,
                            ),
                          })
                        }
                        placeholder="Off"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Right option (on)</Label>
                      <Input
                        className='!h-8 text-xs'
                        value={getToggleLabels(field).on}
                        onChange={(e) =>
                          onUpdate(field.id, {
                            optionItems: toggleOptionItems(
                              e.target.value,
                              getToggleLabels(field).off,
                            ),
                          })
                        }
                        placeholder="On"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <OptionItemsEditor
                      items={getOptionItems(field)}
                      onChange={(optionItems) =>
                        onUpdate(field.id, {
                          optionItems,
                          options: optionItems.map((o) => o.label),
                        })
                      }
                    />
                    {(field.type === 'radio' ||
                      field.type === 'multicheckbox') && (
                        <div className="space-y-1.5">
                          <Label className="text-xs">Option layout</Label>
                          <Select
                            value={field.optionLayout ?? 'vertical'}
                            onValueChange={(v) =>
                              onUpdate(field.id, {
                                optionLayout: v as FormField['optionLayout'],
                              })
                            }
                          >
                            <SelectTrigger className='text-xs !h-8'>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="vertical" className='text-xs'>Vertical list</SelectItem>
                              <SelectItem value="horizontal" className='text-xs'>
                                Horizontal row
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                  </>
                )}
              </Section>
            </>
          )}

        {field.type === 'terms' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.terms')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Terms text</Label>
                <Textarea
                  rows={5}
                  value={field.termsText ?? ''}
                  onChange={(e) =>
                    onUpdate(field.id, { termsText: e.target.value })
                  }
                />
              </div>
            </Section>
          </>
        )}

        {field.type === 'date' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.date')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Display format</Label>
                <Select
                  value={field.dateFormat ?? 'yyyy-MM-dd'}
                  onValueChange={(v) =>
                    onUpdate(field.id, {
                      dateFormat: v as FormField['dateFormat'],
                    })
                  }
                >
                  <SelectTrigger className='!h-8'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className='!text-xs'>
                    {DATE_FORMAT_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value} className='text-xs'>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Stored as ISO (yyyy-MM-dd); format applies to display only.
                </p>
              </div>
            </Section>
          </>
        )}

        {field.type === 'daterange' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.dateRange')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Start date label</Label>
                <Input
                  className='!h-8 text-xs'
                  value={field.startLabel ?? ''}
                  onChange={(e) =>
                    onUpdate(field.id, { startLabel: e.target.value })
                  }
                  placeholder="Contract start date"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">End date label</Label>
                <Input
                  className='!h-8 text-xs'
                  value={field.endLabel ?? ''}
                  onChange={(e) =>
                    onUpdate(field.id, { endLabel: e.target.value })
                  }
                  placeholder="Contract end date"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Display format</Label>
                <Select
                  value={field.dateFormat ?? 'yyyy-MM-dd'}
                  onValueChange={(v) =>
                    onUpdate(field.id, {
                      dateFormat: v as FormField['dateFormat'],
                    })
                  }
                >
                  <SelectTrigger className='text-xs !h-8'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DATE_FORMAT_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value} className='text-xs'>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </Section>
          </>
        )}

        {(field.type === 'timestamp' || field.type === 'datetime') && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.dateTime')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Display format</Label>
                <Select
                  value={field.timestampFormat ?? 'yyyy-MM-dd HH:mm'}
                  onValueChange={(v) =>
                    onUpdate(field.id, {
                      timestampFormat: v as FormField['timestampFormat'],
                    })
                  }
                >
                  <SelectTrigger className='text-xs !h-8'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMESTAMP_FORMAT_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value} className='text-xs'>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Stored as ISO 8601; format applies to display only.
                </p>
              </div>
            </Section>
          </>
        )}

        {field.type === 'phone' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.phone')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Default country</Label>
                <Select
                  value={field.defaultCountryIso ?? 'US'}
                  onValueChange={(v) =>
                    onUpdate(field.id, { defaultCountryIso: v })
                  }
                >
                  <SelectTrigger className='!h-8'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTRY_CODES.map((c) => (
                      <SelectItem key={c.iso} value={c.iso} className='text-xs'>
                        {c.name} ({c.dial})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Submitters can change country via the searchable command
                  picker.
                </p>
              </div>
            </Section>
          </>
        )}

        {field.type === 'currency' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.currency')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Default currency</Label>
                <Select
                  value={field.currencyCode ?? 'USD'}
                  onValueChange={(v) => onUpdate(field.id, { currencyCode: v })}
                >
                  <SelectTrigger className='text-xs !h-8'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCY_CODES.map((c) => (
                      <SelectItem key={c.code} value={c.code} className='!text-[10.5px]'>
                        {c.symbol} {c.code} — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {field.currencyCodeOnly ? (
                    <>
                      Submitted as an ISO currency code string (e.g.{' '}
                      <code className="rounded bg-muted px-1">USD</code>).
                      Submitters pick from the currency dropdown only.
                    </>
                  ) : (
                    <>
                      Submitted as{' '}
                      <code className="rounded bg-muted px-1">{`{ currency, amount }`}</code>
                      . Submitters can change currency via the picker.
                    </>
                  )}
                </p>
              </div>
            </Section>
          </>
        )}

        {(field.type === 'text' ||
          field.type === 'textarea' ||
          field.type === 'email' ||
          field.type === 'url') && (
            <>
              <Separator />
              <Section title={t('formBuilder:sections.validation')}>
                <div className="space-y-1.5">
                  <Label className="text-xs">Max length</Label>
                  <Input
                    className="!h-8 text-xs"
                    type="number"
                    min={0}
                    placeholder="e.g. 100"
                    value={field.maxLength ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      onUpdate(field.id, {
                        maxLength:
                          raw === '' || !Number.isFinite(Number(raw))
                            ? undefined
                            : Number(raw),
                      });
                    }}
                  />
                </div>
              </Section>
            </>
          )}

        {(field.type === 'number' ||
          (field.type === 'currency' && !field.currencyCodeOnly) ||
          field.type === 'percentage' ||
          field.type === 'phone') && (
            <>
              <Separator />
              <Section title={t('formBuilder:sections.validation')}>
                <div className="space-y-1.5">
                  <Label className="text-xs">Max</Label>
                  <Input
                    className="!h-8 text-xs"
                    type="number"
                    min={0}
                    placeholder="e.g. 3"
                    value={field.max ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      onUpdate(field.id, {
                        max:
                          raw === '' || !Number.isFinite(Number(raw))
                            ? undefined
                            : Number(raw),
                      });
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Maximum number of digits allowed (e.g. 3 allows 999).
                  </p>
                </div>
              </Section>
            </>
          )}

        {field.type === 'file' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.fileUpload')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Accepted file types</Label>
                <MultiSelect
                  value={parseFileAcceptValues(field.accept)}
                  onValueChange={(values) =>
                    onUpdate(field.id, { accept: formatFileAccept(values) })
                  }
                >
                  <MultiSelectTrigger className="!h-8 text-xs">
                    <MultiSelectValue placeholder="All file types" />
                  </MultiSelectTrigger>
                  <MultiSelectContent>
                    {FILE_ACCEPT_OPTIONS.map((opt) => (
                      <MultiSelectItem className='text-[13px]' key={opt.value} value={opt.value}>
                        {opt.label}
                      </MultiSelectItem>
                    ))}
                  </MultiSelectContent>
                </MultiSelect>
                <p className="text-xs text-muted-foreground">
                  Leave unselected to allow any file type.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Max size (MB)</Label>
                <MaxSizeMbInput
                  className="!h-8 text-xs"
                  value={field.maxSizeMB}
                  onChange={(maxSizeMB) =>
                    onUpdate(field.id, { maxSizeMB })
                  }
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={
                    field.fieldKey === 'msa_document' ||
                      field.id === 'def-msa-document'
                      ? false
                      : !!field.multiple
                  }
                  disabled={
                    field.fieldKey === 'msa_document' ||
                    field.id === 'def-msa-document'
                  }
                  onChange={(e) =>
                    onUpdate(field.id, { multiple: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-border"
                />
                Allow multiple files
                {(field.fieldKey === 'msa_document' ||
                  field.id === 'def-msa-document') && (
                    <span className="text-xs text-muted-foreground">
                      (MSA is single-file only)
                    </span>
                  )}
              </label>
            </Section>
          </>
        )}

        {field.type === 'button' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.button')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Action</Label>
                <Select
                  value={field.action ?? 'submit'}
                  onValueChange={(v) =>
                    onUpdate(field.id, { action: v as ButtonAction })
                  }
                >
                  <SelectTrigger className='!h-8'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUTTON_ACTIONS.map((a) => (
                      <SelectItem key={a.value} value={a.value} className='text-xs'>
                        {t(`formBuilder:buttonActions.${a.value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Style</Label>
                <Select
                  value={field.variant ?? 'default'}
                  onValueChange={(v) =>
                    onUpdate(field.id, { variant: v as ButtonVariant })
                  }
                >
                  <SelectTrigger className='!h-8'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUTTON_VARIANTS.map((v) => (
                      <SelectItem key={v.value} value={v.value} className='text-xs'>
                        {t(`formBuilder:buttonVariants.${v.value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {(field.action === 'submit' || !field.action) && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={field.requireValid !== false}
                    onChange={(e) =>
                      onUpdate(field.id, { requireValid: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-border"
                  />
                  Enable only when required fields are filled
                </label>
              )}
            </Section>
          </>
        )}

        {field.type === 'formula' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.formula')}>
              <div className="space-y-1.5">
                <Label className="text-xs">Expression</Label>
                <Input
                  value={field.formulaExpression ?? ''}
                  onChange={(e) =>
                    onUpdate(field.id, { formulaExpression: e.target.value })
                  }
                  placeholder="{{amount}} * 1.08"
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Use{' '}
                  <code className="rounded bg-muted px-1">{`{{fieldKey}}`}</code>{' '}
                  tokens and basic arithmetic (+, -, *, /).
                </p>
              </div>
            </Section>
          </>
        )}

        {field.type === 'total' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.total')}>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  Field keys to sum (comma-separated, optional)
                </Label>
                <Input
                  value={(field.totalFieldKeys ?? []).join(', ')}
                  onChange={(e) =>
                    onUpdate(field.id, {
                      totalFieldKeys: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="amount, tax, fee"
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Leave empty to sum all number, currency, and percentage
                  fields.
                </p>
              </div>
            </Section>
          </>
        )}

        {(field.type === 'api' || field.type === 'dynamicselect') && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.api')}>
              <div className="space-y-1.5">
                <Label className="text-xs">API URL</Label>
                <Input
                  value={field.apiUrl ?? ''}
                  onChange={(e) =>
                    onUpdate(field.id, { apiUrl: e.target.value })
                  }
                  placeholder="https://api.example.com/options"
                  className="font-mono text-xs"
                />
              </div>
            </Section>
          </>
        )}

        <Separator />

        <Section title={t('formBuilder:sections.behavior')}>
          {!decorative && field.type !== 'button' && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!field.required}
                  disabled={!!field.locked || !!field.readOnly}
                  onChange={(e) => {
                    const required = e.target.checked;
                    onUpdate(field.id, {
                      required,
                      ...(required ? { readOnly: false } : {}),
                    });
                  }}
                  className="h-4 w-4 rounded border-border disabled:opacity-60"
                />
                Required field
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!field.readOnly}
                  disabled={
                    !!field.locked || !!field.readOnlyLocked || !!field.required
                  }
                  onChange={(e) => {
                    const readOnly = e.target.checked;
                    onUpdate(field.id, {
                      readOnly,
                      ...(readOnly ? { required: false } : {}),
                    });
                  }}
                  className="h-4 w-4 rounded border-border disabled:opacity-60"
                />
                Read only
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!field.showInList}
                  disabled={!!field.locked}
                  onChange={(e) =>
                    onUpdate(field.id, { showInList: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-border disabled:opacity-60"
                />
                Show in list
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!field.businessLogic}
                  onChange={(e) =>
                    onUpdate(field.id, { businessLogic: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-border"
                />
                Business logic
              </label>
            </>
          )}
        </Section>

        {!decorative && field.type !== 'button' && (
          <>
            <Separator />
            <Section title={t('formBuilder:sections.conditionalLogic')}>
              <FieldRulesEditor
                field={field}
                allFields={allFields}
                onUpdate={(patch) => onUpdate(field.id, patch)}
              />
            </Section>
          </>
        )}

        <Separator />

        {isFreeLayout ? (
          <Section title={t('formBuilder:sections.positionSize')}>
            <div className="grid grid-cols-2 gap-2">
              {(['x', 'y', 'width', 'height'] as const).map((key) => (
                <div key={key} className="space-y-1">
                  <Label className="text-[10px] uppercase text-muted-foreground">
                    {key}
                  </Label>
                  <Input
                    type="number"
                    min={
                      key === 'width'
                        ? size.minWidth
                        : key === 'height'
                          ? size.minHeight
                          : 0
                    }
                    value={field[key] ?? ''}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (!Number.isFinite(n)) return;
                      onUpdate(field.id, { [key]: n });
                    }}
                  />
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Drag the grip handle on the canvas to move, or use the corner dot
              to resize.
            </p>
          </Section>
        ) : (
          <Section title={t('formBuilder:sections.columnLayout')}>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  Columns spanned (grid has {getColumnCount(settings)} columns)
                </Label>
                <Select
                  value={String(
                    resolveFieldColSpan(field, getColumnCount(settings)),
                  )}
                  onValueChange={(v) => {
                    const columnCount = getColumnCount(settings);
                    const span = Number(v) as ColSpan;
                    const canvasWidth =
                      settings.canvasWidth ?? CANVAS_DEFAULT_WIDTH;
                    onUpdate(
                      field.id,
                      patchColSpan(field, span, columnCount, canvasWidth),
                    );
                  }}
                >
                  <SelectTrigger className="text-xs !h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from(
                      { length: getColumnCount(settings) },
                      (_, i) => {
                        const span = (i + 1) as ColSpan;
                        return (
                          <SelectItem key={span} value={String(span)} className='text-xs'>
                            {colSpanLabel(span, getColumnCount(settings))}
                          </SelectItem>
                        );
                      },
                    )}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Drag the right edge on the canvas or use the span arrows in
                  the field toolbar.
                </p>
              </div>
              {/* <div className="space-y-1.5">
                <Label className="text-xs">Horizontal alignment</Label>
                <ToggleGroup
                  type="single"
                  value={field.fieldAlign ?? 'left'}
                  onValueChange={(v) => {
                    if (v) onUpdate(field.id, { fieldAlign: v as FieldAlign });
                  }}
                  className="flex w-full justify-stretch"
                >
                  <ToggleGroupItem value="left" className="flex-1 text-xs">
                    Left
                  </ToggleGroupItem>
                  <ToggleGroupItem value="center" className="flex-1 text-xs">
                    Center
                  </ToggleGroupItem>
                  <ToggleGroupItem value="right" className="flex-1 text-xs">
                    Right
                  </ToggleGroupItem>
                </ToggleGroup>
              </div> */}
            </div>
          </Section>
        )}
      </div>

      <div className="border-t border-border p-4">
        {!field.locked ? (
          <Button
            variant="outline"
            size="sm"
            className="w-full text-destructive hover:text-destructive"
            onClick={() => onRemove(field.id)}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Remove field
          </Button>
        ) : (
          <p className="text-center text-xs text-muted-foreground">
            Default field — cannot be removed
          </p>
        )}
      </div>
    </div>
  );
}
