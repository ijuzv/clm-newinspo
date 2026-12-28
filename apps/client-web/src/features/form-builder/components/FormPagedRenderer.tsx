import { useMemo, useState } from 'react';
import { FormCanvasRenderer } from './FormCanvasRenderer.js';
import { Button } from '../ui/button.js';
import { cn } from '../lib/utils.js';
import {
  buildNavigationSteps,
  getNavigationMode,
  isStepValid,
  type FormNavStep,
} from '../lib/form-navigation.js';
import type {
  ButtonAction,
  FormField,
  FormSettings,
} from '../lib/form-types.js';
import { ChevronLeft, ChevronRight } from './icons.js';

interface FormPagedRendererProps {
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
  /** Fill-page only: reflow free canvas; designer leaves this unset. */
  responsiveCanvas?: boolean;
}

function StepperBar({
  steps,
  current,
  onSelect,
}: {
  steps: FormNavStep[];
  current: number;
  onSelect: (index: number) => void;
}) {
  return (
    <nav
      className="mb-6 flex flex-wrap items-center gap-2"
      aria-label="Form steps"
    >
      {steps.map((step, index) => {
        const active = index === current;
        const done = index < current;
        return (
          <button
            key={step.id}
            type="button"
            onClick={() => onSelect(index)}
            className={cn(
              'flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors',
              active && 'border-primary bg-primary/10 text-primary',
              !active &&
              done &&
              'border-brand-border bg-brand-hover text-foreground',
              !active &&
              !done &&
              'border-brand-border text-brand-muted hover:bg-brand-hover',
            )}
          >
            <span
              className={cn(
                'flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-brand-border text-brand-ink/80',
              )}
            >
              {index + 1}
            </span>
            <span className="max-w-[7rem] truncate font-medium sm:max-w-[10rem]">
              {step.title}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

function PaginationBar({ current, total }: { current: number; total: number }) {
  return (
    <p className="mb-4 text-sm text-muted-foreground">
      Page {current + 1} of {total}
    </p>
  );
}

export function FormPagedRenderer(props: FormPagedRendererProps) {
  const {
    fields,
    settings,
    values,
    onChange,
    onAction,
    submitting,
    valid,
    className,
  } = props;
  const mode = getNavigationMode(settings);
  const [pageIndex, setPageIndex] = useState(0);

  const steps = useMemo(
    () => buildNavigationSteps(fields, settings, values),
    [fields, settings, values],
  );

  const safeIndex = Math.min(pageIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex] ?? steps[0];
  const isLast = safeIndex >= steps.length - 1;
  const stepValid = currentStep
    ? isStepValid(currentStep.fields, fields, values)
    : true;

  if (mode === 'single' || steps.length <= 1) {
    return <FormCanvasRenderer {...props} />;
  }

  return (
    <div className={className}>
      {mode === 'stepper' && (
        <StepperBar
          steps={steps}
          current={safeIndex}
          onSelect={(i) => setPageIndex(i)}
        />
      )}
      {mode === 'paginated' && (
        <PaginationBar current={safeIndex} total={steps.length} />
      )}

      {currentStep?.subtitle && mode === 'stepper' && (
        <p className="mb-4 text-sm text-muted-foreground">
          {currentStep.subtitle}
        </p>
      )}

      <FormCanvasRenderer
        fields={currentStep?.fields ?? []}
        settings={settings}
        values={values}
        onChange={onChange}
        onAction={onAction}
        submitting={submitting}
        valid={valid && stepValid}
        fieldErrors={props.fieldErrors}
        responsiveCanvas={props.responsiveCanvas}
      />

      <div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
          disabled={safeIndex === 0}
          onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
        >
          <ChevronLeft className="me-1 h-4 w-4" />
          Previous
        </Button>
        {!isLast ? (
          <Button
            type="button"
            size="sm"
            className="w-full sm:w-auto"
            disabled={!stepValid}
            onClick={() =>
              setPageIndex((i) => Math.min(steps.length - 1, i + 1))
            }
          >
            Next
            <ChevronRight className="ms-1 h-4 w-4" />
          </Button>
        ) : (
          <span className="text-center text-xs text-muted-foreground sm:text-end">
            Review and submit on this step
          </span>
        )}
      </div>
    </div>
  );
}
