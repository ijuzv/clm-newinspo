import { useState } from 'react';
import { FieldRenderer } from '../../../components/FieldRenderer.js';
import { Button } from '../ui/button.js';
import {
  CANVAS_DEFAULT_WIDTH,
  COL_SPAN_CLASS,
  RESPONSIVE_GRID_COLS_CLASS,
  accordionFieldHeight,
  computeCanvasHeight,
  fieldAlignClass,
  getColumnCount,
  getLayoutMode,
  resolveFieldColSpan,
  FIELD_DEFAULT_SIZES,
} from '../lib/form-layout.js';
import { cn } from '../lib/utils.js';
import {
  getVisibleFields,
  type ButtonAction,
  type FormField,
  type FormSettings,
} from '../lib/form-types.js';

interface FormCanvasRendererProps {
  fields: FormField[];
  settings: FormSettings;
  values: Record<string, unknown>;
  onChange: (id: string, value: unknown) => void;
  onAction?: (action: ButtonAction | undefined) => void;
  submitting?: boolean;
  valid?: boolean;
  className?: string;
  /** Per-field validation messages keyed by field id. */
  fieldErrors?: Record<string, string>;
  /**
   * Preview / fill-page: content-height flow layout — never the empty A4 page
   * box. Designer free-canvas leaves this unset.
   */
  responsiveCanvas?: boolean;
}

function isWideFillField(field: FormField): boolean {
  const width = field.width ?? FIELD_DEFAULT_SIZES[field.type].width;
  return (
    width >= 400 ||
    field.type === 'textarea' ||
    field.type === 'richtext' ||
    field.type === 'file' ||
    field.type === 'signature' ||
    field.type === 'terms' ||
    field.type === 'banner' ||
    field.type === 'header' ||
    field.type === 'formheader' ||
    field.type === 'separator' ||
    field.type === 'accordion' ||
    field.type === 'radio' ||
    field.type === 'toggle' ||
    field.type === 'currency' ||
    field.type === 'daterange' ||
    field.type === 'evaluationCriteria' ||
    field.type === 'pricingCriteria'
  );
}

function renderGridFields({
  fields,
  settings,
  values,
  onChange,
  onAction,
  submitting,
  valid,
  className,
  fieldErrors,
  visibleFields,
}: {
  fields: FormField[];
  settings: FormSettings;
  values: Record<string, unknown>;
  onChange: (id: string, value: unknown) => void;
  onAction?: (action: ButtonAction | undefined) => void;
  submitting?: boolean;
  valid: boolean;
  className?: string;
  fieldErrors?: Record<string, string>;
  visibleFields: FormField[];
}) {
  const columnCount = getColumnCount(settings);
  return (
    <div className={cn('h-fit w-full min-w-0', className)}>
      <div
        className={cn(
          'grid items-start gap-x-4 gap-y-5 sm:gap-y-7',
          RESPONSIVE_GRID_COLS_CLASS[columnCount],
        )}
      >
        {visibleFields.map((f) => {
          const span = resolveFieldColSpan(f, columnCount);
          return (
            <div
              key={f.id}
              className={cn(
                'h-auto min-w-0 max-sm:col-span-full',
                COL_SPAN_CLASS[span],
              )}
            >
              <div
                className={cn(
                  'flex w-full min-w-0',
                  fieldAlignClass(f.fieldAlign),
                )}
              >
                <div
                  className={cn(
                    'min-w-0',
                    f.type === 'button' ? 'w-auto max-w-full' : 'w-full',
                  )}
                >
                  {renderField(
                    f,
                    fields,
                    values,
                    onChange,
                    onAction,
                    submitting,
                    valid,
                    fieldErrors,
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FormCanvasRenderer({
  fields,
  settings,
  values,
  onChange,
  onAction,
  submitting,
  valid = true,
  className,
  fieldErrors,
  responsiveCanvas = false,
}: FormCanvasRendererProps) {
  const [accordionOpen, setAccordionOpen] = useState<Record<string, boolean>>(
    {},
  );
  const mode = getLayoutMode(settings, fields);
  const visibleFields = getVisibleFields(fields, values);

  // Preview/fill: always content-height — never reserve the empty A4 page box.
  if (responsiveCanvas) {
    if (mode === 'grid') {
      return renderGridFields({
        fields,
        settings,
        values,
        onChange,
        onAction,
        submitting,
        valid,
        className,
        fieldErrors,
        visibleFields,
      });
    }

    const ordered = [...visibleFields].sort(
      (a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0),
    );

    return (
      <div className={cn('h-fit w-full min-w-0', className)}>
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-5">
          {ordered.map((f) => {
            const isAccordion = f.type === 'accordion';
            const expanded = accordionOpen[f.id] ?? false;
            return (
              <div
                key={f.id}
                className={cn(
                  'h-auto min-w-0',
                  isWideFillField(f) ? 'sm:col-span-2' : '',
                )}
              >
                {renderField(
                  f,
                  fields,
                  values,
                  onChange,
                  onAction,
                  submitting,
                  valid,
                  fieldErrors,
                  isAccordion
                    ? {
                        accordionOpen: expanded,
                        onAccordionOpenChange: (open) =>
                          setAccordionOpen((s) => ({ ...s, [f.id]: open })),
                      }
                    : undefined,
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'grid') {
    return renderGridFields({
      fields,
      settings,
      values,
      onChange,
      onAction,
      submitting,
      valid,
      className,
      fieldErrors,
      visibleFields,
    });
  }

  // Designer only: free-canvas absolute layout with print page height.
  const canvasWidth = settings.canvasWidth ?? CANVAS_DEFAULT_WIDTH;
  const canvasHeight = computeCanvasHeight(fields, settings);

  return (
    <div className={className}>
      <div
        className="relative mx-auto"
        style={{ width: canvasWidth, minHeight: canvasHeight }}
      >
        {visibleFields.map((f) => {
          const w = f.width ?? FIELD_DEFAULT_SIZES[f.type].width;
          const isAccordion = f.type === 'accordion';
          const expanded = accordionOpen[f.id] ?? false;
          const h = isAccordion
            ? accordionFieldHeight(f, expanded)
            : (f.height ?? FIELD_DEFAULT_SIZES[f.type].height);
          return (
            <div
              key={f.id}
              className={cn(
                'absolute',
                f.type === 'file' ? 'overflow-visible' : 'overflow-hidden',
              )}
              style={{ left: f.x ?? 0, top: f.y ?? 0, width: w, height: h }}
            >
              {renderField(
                f,
                fields,
                values,
                onChange,
                onAction,
                submitting,
                valid,
                fieldErrors,
                isAccordion
                  ? {
                      accordionOpen: expanded,
                      onAccordionOpenChange: (open) =>
                        setAccordionOpen((s) => ({ ...s, [f.id]: open })),
                    }
                  : undefined,
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function renderField(
  f: FormField,
  fields: FormField[],
  values: Record<string, unknown>,
  onChange: (id: string, value: unknown) => void,
  onAction: ((action: ButtonAction | undefined) => void) | undefined,
  submitting: boolean | undefined,
  valid: boolean,
  fieldErrors: Record<string, string> | undefined,
  accordionProps?: {
    accordionOpen: boolean;
    onAccordionOpenChange: (open: boolean) => void;
  },
) {
  if (f.type === 'button') {
    const isSubmit = (f.action ?? 'submit') === 'submit';
    const gated = isSubmit && f.requireValid !== false;
    return (
      <Button
        type="button"
        variant={f.variant ?? 'default'}
        onClick={() => onAction?.(f.action)}
        disabled={submitting || (gated && !valid)}
        className="h-full min-h-10 w-full sm:w-auto"
      >
        {f.label || 'Button'}
      </Button>
    );
  }

  return (
    <FieldRenderer
      field={f}
      value={
        values[f.id] ?? (f.fieldKey ? values[f.fieldKey] : undefined)
      }
      onChange={(v) => onChange(f.id, v)}
      disabled={submitting}
      allFields={fields}
      allValues={values}
      error={fieldErrors?.[f.id]}
      accordionOpen={accordionProps?.accordionOpen}
      onAccordionOpenChange={accordionProps?.onAccordionOpenChange}
    />
  );
}
