import {
  createStepId,
  defaultMetadataStep,
  describeConfiguredPath,
  resequenceSteps,
  type MetadataWorkflow,
  type MetadataWorkflowStep,
  approverSummary,
} from '@clm/workflow';
import { useTranslation } from '@clm/language';
import type {
  FormListItem,
  WorkflowDirectory,
} from '../../lib/workflow-setups-api.js';
import { Button } from '../../features/form-builder/ui/button.js';

import type { FormField } from '../../features/form-builder/lib/form-types.js';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../features/form-builder/ui/collapsible.js';
import {
  MetadataStepEditor,
  defaultOpenSections,
} from './MetadataStepEditor.js';
import {
  HelpTip,
  StepSequenceBadge,
  WorkflowPathBreadcrumb,
  wf,
} from './workflow-ui.js';
import { buildStepConfigSummary } from './lib/step-config-summary.js';
import {
  applyProfileDefaults,
  workflowDesignerProfile,
} from './lib/workflow-form-type-profile.js';
import { useState, type ReactNode } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { cn } from '../../features/form-builder/lib/utils.js';



function initialExpanded(_steps: MetadataWorkflowStep[]): Set<string> {
  // ponytail: start collapsed so the list reads as a summary; expand for edits
  return new Set();
}

export function MetadataWorkflowStepsPanel({
  workflow,
  onChange,
  formFields,
  directory,
  questionnaireForms,
  details,
  formTypeCode,
  allowMultipleEvaluationSteps = false,
}: {
  workflow: MetadataWorkflow;
  onChange: (workflow: MetadataWorkflow) => void;
  formFields: FormField[];
  directory: WorkflowDirectory;
  questionnaireForms: FormListItem[];
  /** Optional block rendered above the Approval steps section (same card). */
  details?: ReactNode;
  formTypeCode?: string;
  /** Existing Evaluation workflows that already have 2+ steps keep Add step. */
  allowMultipleEvaluationSteps?: boolean;
}) {
  const { t } = useTranslation();
  const profile = workflowDesignerProfile(formTypeCode);
  const [sectionOpenByStep, setSectionOpenByStep] = useState<
    Record<string, string[]>
  >(() =>
    Object.fromEntries(
      workflow.steps.map((s) => [s.id, defaultOpenSections(s)]),
    ),
  );
  const [expandedStepIds, setExpandedStepIds] = useState<Set<string>>(() =>
    initialExpanded(workflow.steps),
  );

  const pathPreview = describeConfiguredPath(
    workflow,
    (step) => step.name?.trim() || approverSummary(step),
  );



  function setStepExpanded(stepId: string, open: boolean) {
    setExpandedStepIds((prev) => {
      const next = new Set(prev);
      if (open) next.add(stepId);
      else next.delete(stepId);
      return next;
    });
  }

  function expandAll() {
    setExpandedStepIds(new Set(workflow.steps.map((s) => s.id)));
  }

  function collapseAll() {
    setExpandedStepIds(new Set());
  }

  function updateStep(index: number, step: MetadataWorkflowStep) {
    const steps = [...workflow.steps];
    steps[index] = step;
    onChange({ ...workflow, steps: resequenceSteps(steps) });
  }

  function moveStep(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= workflow.steps.length) return;
    const steps = [...workflow.steps];
    const [item] = steps.splice(index, 1);
    steps.splice(target, 0, item!);
    onChange({ ...workflow, steps: resequenceSteps(steps) });
  }

  function removeStep(index: number) {
    const removed = workflow.steps[index];
    if (removed) {
      setExpandedStepIds((prev) => {
        const next = new Set(prev);
        next.delete(removed.id);
        return next;
      });
    }
    onChange({
      ...workflow,
      steps: resequenceSteps(workflow.steps.filter((_, i) => i !== index)),
    });
  }

  function addStep() {
    if (
      profile.lockToSingleStep &&
      !allowMultipleEvaluationSteps &&
      workflow.steps.length >= 1
    ) {
      return;
    }
    const nextIndex = workflow.steps.length + 1;
    const id = createStepId();
    const step = applyProfileDefaults(
      defaultMetadataStep({
        id,
        name: profile.defaultStepName(nextIndex),
        sequence: nextIndex,
      }),
      profile,
    );
    onChange({
      ...workflow,
      steps: resequenceSteps([...workflow.steps, step]),
    });
    setSectionOpenByStep((prev) => ({
      ...prev,
      [id]: defaultOpenSections(step),
    }));
    setExpandedStepIds((prev) => new Set([...prev, id]));
  }

  const allExpanded =
    workflow.steps.length > 0 && expandedStepIds.size === workflow.steps.length;
  const allCollapsed = expandedStepIds.size === 0;
  const stepCount = workflow.steps.length;

  return (
    <div className="flex w-full flex-col">
      {details ? (
        <div className="border-b border-brand-border">{details}</div>
      ) : null}

      <div className="w-full border-b border-brand-border bg-brand-hover/50 px-3 py-2 sm:px-4">
        <div className="flex flex-col sm:flex-row w-full gap-1 sm:items-center justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              {t('workflow:approvalSteps')}
            </h2>
            <HelpTip text={t('workflow:approvalStepsHint')} />
            {stepCount > 0 && (
              <span className="rounded-full bg-brand-hover px-2 py-0.5 text-[11px] font-medium text-brand-ink/70">
                {t('workflow:stepCount', { count: stepCount })}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-start gap-1">
            {stepCount > 1 && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-xs"
                  disabled={allExpanded}
                  onClick={expandAll}
                >
                  {t('workflow:expandAll')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-xs"
                  disabled={allCollapsed}
                  onClick={collapseAll}
                >
                  {t('workflow:collapseAll')}
                </Button>
                <span
                  className="mx-0.5 hidden h-5 w-px bg-brand-border sm:block"
                  aria-hidden
                />
              </>
            )}

            {/* <div className="flex items-center gap-1">
                <span className={cn('hidden text-[11px] sm:inline', wf.muted)}>
                  {t('workflow:duplicatePolicy')}
                </span>
                <HelpTip text={t('workflow:duplicatePolicyHint')} />
                <Select
                  value={workflow.duplicatePolicy}
                  onValueChange={(v) =>
                    onChange({
                      ...workflow,
                      duplicatePolicy: v as DuplicatePolicy,
                    })
                  }
                >
                  <SelectTrigger
                    className={cn(wf.control, 'h-8 w-46 text-xs')}
                    aria-label={t('workflow:duplicatePolicy')}
                  >
                    <SelectValue displayValue={t(`workflow:${policyLabel}`)} />
                  </SelectTrigger>
                  <SelectContent>
                    {DUPLICATE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {t(`workflow:${opt.labelKey}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div> */}

            <Button
              type="button"
              size="sm"
              className="h-8 gap-1"
              disabled={
                profile.lockToSingleStep &&
                !allowMultipleEvaluationSteps &&
                stepCount >= 1
              }
              onClick={addStep}
            >
              <PlusIcon className={wf.icon} />
              {t('workflow:addStep')}
            </Button>
          </div>
        </div>
        {stepCount > 0 && (
          <div className="mt-2 flex flex-col w-full lg:flex-row lg:items-center gap-2 border-t border-brand-border/70 pt-2">
            <p className={cn(wf.label, 'mb-0 shrink-0 whitespace-nowrap')}>
              {t('workflow:pathPreview')}
            </p>
            <div className="min-w-0 flex-1">
              <WorkflowPathBreadcrumb path={pathPreview} />
            </div>
          </div>
        )}
      </div>

      <div className="flex w-full flex-col gap-2 p-3 sm:p-4">
        {!workflow.steps.length && (
          <div className="rounded-lg border border-dashed border-brand-border bg-brand-hover/80 px-4 py-8 text-center">
            <p className={cn(wf.caption)}>{t('workflow:emptyStepsBody')}</p>
          </div>
        )}

        {workflow.steps.map((step, index) => {
          const expanded = expandedStepIds.has(step.id);
          const summary = buildStepConfigSummary(step, directory, {
            always: t('workflow:hintAlways'),
            rules: (count) => t('workflow:hintRules', { count }),
            disabled: t('workflow:disabled'),
            notify: t('workflow:hintMailOn'),
            esign: t('workflow:hintSignOn'),
            noEsign: t('workflow:hintEsignOff'),
            referback: t('workflow:hintReferback'),
            delegation: t('workflow:hintDelegation'),
            endOnReject: t('workflow:hintEndOnReject'),
            returnSubmitter: t('workflow:hintReturnSubmitter'),
          });
          return (
            <Collapsible
              key={step.id}
              open={expanded}
              onOpenChange={(open) => setStepExpanded(step.id, open)}
              className={cn(
                'overflow-hidden rounded-lg border bg-clm-surface transition-shadow',
                expanded
                  ? 'border-primary/30 shadow-sm ring-1 ring-primary/10'
                  : 'border-brand-border hover:border-brand-border',
                !step.enabled && 'opacity-60',
              )}
            >
              <div className="flex items-center">
                <CollapsibleTrigger
                  className={cn(
                    wf.ribbon,
                    'min-w-0 flex-1 items-start gap-2 py-2.5 transition-colors sm:items-center',
                    expanded ? 'bg-brand-hover' : 'hover:bg-brand-hover/60',
                  )}
                >
                  <StepSequenceBadge index={index} />
                  <div className="min-w-0 flex-1 space-y-1 text-start">
                    <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                      <span className="min-w-0">
                        <span className="block text-[9px] font-semibold uppercase tracking-wide text-brand-ink/45">
                          {t('workflow:stepName')}
                        </span>
                        <span
                          className={cn(
                            wf.title,
                            'block truncate font-semibold',
                          )}
                        >
                          {step.name || `Step ${index + 1}`}
                        </span>
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[9px] font-semibold uppercase tracking-wide text-brand-ink/45">
                          {t('workflow:sectionRole')}
                        </span>
                        <span className="block truncate text-xs font-medium text-brand-ink/70">
                          {summary.role}
                        </span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <span className="rounded-md bg-brand-hover px-1.5 py-0.5 text-[10px] font-medium text-brand-ink/70">
                        {summary.conditions}
                      </span>
                      {summary.flags.map((flag) => (
                        <span
                          key={flag}
                          className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {flag}
                        </span>
                      ))}
                    </div>
                  </div>
                  <ChevronDownIcon
                    className={cn(
                      wf.chevron,
                      'mt-1 shrink-0 sm:mt-0',
                      expanded && 'rotate-180',
                    )}
                  />
                </CollapsibleTrigger>
                <div
                  className="flex shrink-0 items-center gap-0.5 pe-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={index === 0}
                    aria-label="Move step up"
                    onClick={() => moveStep(index, -1)}
                  >
                    <ArrowUpIcon className={wf.icon} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={index === workflow.steps.length - 1}
                    aria-label="Move step down"
                    onClick={() => moveStep(index, 1)}
                  >
                    <ArrowDownIcon className={wf.icon} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-danger"
                    aria-label="Remove step"
                    onClick={() => removeStep(index)}
                  >
                    <TrashIcon className={wf.icon} />
                  </Button>
                </div>
              </div>

              <CollapsibleContent className="border-t border-brand-border bg-brand-hover/30 p-2">
                <MetadataStepEditor
                  step={step}
                  onChange={(s) => updateStep(index, s)}
                  formFields={formFields}
                  directory={directory}
                  questionnaireForms={questionnaireForms}
                  profile={profile}
                  usedRoleCodes={workflow.steps
                    .filter((s) => s.id !== step.id)
                    .map((s) => s.approverConfig.roleCode)
                    .filter((code): code is string => !!code)}
                  openSections={
                    sectionOpenByStep[step.id] ?? defaultOpenSections(step)
                  }
                  onOpenSectionsChange={(sections) =>
                    setSectionOpenByStep((prev) => ({
                      ...prev,
                      [step.id]: sections,
                    }))
                  }
                />
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>
    </div>
  );
}
