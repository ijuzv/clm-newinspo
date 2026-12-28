import {
  simulateMetadataWorkflow,
  validateWorkflow,
  compileMetadataForPreview,
  validateMetadataStep,
  type MetadataWorkflow,
} from '@clm/workflow';
import { useTranslation } from '@clm/language';
import { useMemo, useState } from 'react';
import type { FormField } from '../../features/form-builder/lib/form-types.js';
import { workflowDesignerProfile } from './lib/workflow-form-type-profile.js';
import { Card } from '../../features/form-builder/ui/card.js';
import { Input } from '../../features/form-builder/ui/input.js';
import { Button } from '../../features/form-builder/ui/button.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../features/form-builder/ui/select.js';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../features/form-builder/ui/collapsible.js';
import { HelpTip, WorkflowFieldLabel, wf } from './workflow-ui.js';
import {
  buildStepSegmentDetails,
  describeRuleGroup,
  explainStepConditions,
  type PreviewQuestionnaire,
  type PreviewRule,
  type PreviewRuleGroup,
  type StepConditionExplanation,
} from './lib/workflow-preview-summary.js';
import { buildStepConfigSummary } from './lib/step-config-summary.js';
import {
  sampleInputKind,
  selectOptionsForField,
  valueInputType,
} from './lib/condition-field-types.js';
import type { WorkflowDirectory } from '../../lib/workflow-setups-api.js';
import {
  ArrowPathIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { cn } from '../../features/form-builder/lib/utils.js';

const EMPTY_DIRECTORY: WorkflowDirectory = {
  users: [],
  roles: [],
  groups: [],
  departments: [],
};

function PreviewDetailList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1 text-xs text-brand-ink/70">
      {items.map((item) => (
        <li key={item} className="flex gap-1.5">
          <span className="mt-[0.4rem] h-1 w-1 shrink-0 rounded-full bg-primary" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function ConditionRuleRow({ rule }: { rule: PreviewRule }) {
  const evaluated = typeof rule.passed === 'boolean';
  return (
    <div
      className={cn(
        'rounded-md border px-2 py-1.5 text-xs shadow-sm',
        !evaluated && 'border-slate-200 bg-clm-surface dark:border-slate-700',
        evaluated &&
          rule.passed &&
          'border-emerald-300/80 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30',
        evaluated &&
          !rule.passed &&
          'border-rose-300/80 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30',
      )}
    >
      <div className="grid gap-1 sm:grid-cols-[1.25fr_0.8fr_1fr]">
        <span className="font-medium text-foreground">{rule.field}</span>
        <span className="text-brand-muted">{rule.operator}</span>
        <span className="font-mono text-brand-ink/80">{rule.value ?? '—'}</span>
      </div>
      {evaluated && (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px]">
          <span
            className={cn(
              'rounded-full px-1.5 py-0.5 font-bold uppercase tracking-wide',
              rule.passed
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
            )}
          >
            {rule.passed ? 'Met' : 'Not met'}
          </span>
          <span className="text-brand-muted">
            Sample: <span className="font-mono">{rule.actual ?? 'empty'}</span>
          </span>
        </div>
      )}
    </div>
  );
}

function ConditionEvaluation({
  explanation,
}: {
  explanation: StepConditionExplanation;
}) {
  return (
    <div className="space-y-2">
      <p
        className={cn(
          'rounded-md px-2 py-1.5 text-[11px] font-medium',
          explanation.included
            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
            : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200',
        )}
      >
        {explanation.summary}
      </p>
      {explanation.rules.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-brand-muted">
            {explanation.match === 'all'
              ? 'Combine with AND'
              : 'Combine with OR'}
          </p>
          {explanation.rules.map((rule) => (
            <ConditionRuleRow key={rule.id} rule={rule} />
          ))}
        </div>
      )}
    </div>
  );
}

function ruleCount(group: PreviewRuleGroup): number {
  return (
    group.rules.length +
    group.groups.reduce((total, child) => total + ruleCount(child), 0)
  );
}

function conditionDetails(group: PreviewRuleGroup): string[] {
  return [
    ...group.rules.map(
      (rule) =>
        `${rule.field} ${rule.operator}${rule.value ? ` ${rule.value}` : ''}`,
    ),
    ...group.groups.flatMap(conditionDetails),
  ];
}

function SimulatedPathNodes({
  workflow,
  formFields,
  directory,
  steps,
}: {
  workflow: MetadataWorkflow;
  formFields: FormField[];
  directory: WorkflowDirectory;
  steps: Array<{ stepId: string; name: string; label: string }>;
}) {
  const { t } = useTranslation();
  const activeStepIds = new Set(steps.map((step) => step.stepId));
  const configuredSteps = workflow.steps;

  return (
    <Card className="wf-preview-card wf-preview-path min-w-0 overflow-visible">
      <div className="wf-path-header">
        <h4 className="text-sm font-semibold text-foreground">
          {t('workflow:previewPathTitle')}
        </h4>
        <div className="wf-path-legend" aria-label="Path status legend">
          <span>
            <i className="wf-path-dot wf-path-dot--included" />
            {t('workflow:previewNodeIncluded')}
          </span>
          <span>
            <i className="wf-path-dot wf-path-dot--excluded" />
            {t('workflow:previewNodeExcluded')}
          </span>
        </div>
      </div>
      <div
        className="wf-node-scroll"
        role="region"
        aria-label={t('workflow:previewPathTitle')}
      >
        {configuredSteps.length ? (
          <ol className="wf-node-track">
            {configuredSteps.map((step, index) => {
              const included = activeStepIds.has(step.id);
              const simulatedStep = steps.find(
                (candidate) => candidate.stepId === step.id,
              );
              const stateLabel = included
                ? t('workflow:previewNodeIncluded')
                : t('workflow:previewNodeExcluded');
              const role =
                directory.roles.find(
                  (candidate) =>
                    candidate.code === step.approverConfig.roleCode ||
                    candidate.id === step.approverConfig.roleId,
                )?.label ??
                step.approverConfig.roleCode ??
                simulatedStep?.label ??
                t('workflow:selectRole');
              const describedConditions = describeRuleGroup(
                step.includeWhen,
                formFields,
              );
              const conditions = ruleCount(describedConditions);
              const details = conditionDetails(describedConditions);
              const conditionLabel = conditions
                ? t('workflow:hintRules', { count: conditions })
                : t('workflow:hintAlways');
              const hoverDetails = details.length
                ? details.join(' | ')
                : conditionLabel;
              const hoverMessage = [
                `${index + 1}. ${step.name || t('workflow:stepName')}`,
                `${t('workflow:sectionRole')}: ${role}`,
                `${t('workflow:sectionConditions')}: ${hoverDetails}`,
                `${t('workflow:previewNodeStatus')}: ${stateLabel}`,
              ].join('\n');

              return (
                <li key={step.id} className="wf-node-item">
                  {index > 0 && (
                    <span
                      className={cn(
                        'wf-node-connector',
                        included
                          ? 'wf-node-connector--included'
                          : 'wf-node-connector--excluded',
                      )}
                      aria-hidden
                    >
                      <ChevronRightIcon />
                    </span>
                  )}
                  <article
                    className={cn(
                      'wf-flow-node',
                      included
                        ? 'wf-flow-node--included'
                        : 'wf-flow-node--excluded',
                    )}
                    tabIndex={0}
                    title={hoverMessage}
                    aria-label={hoverMessage.replace(/\n/g, '. ')}
                  >
                    <span className="wf-flow-node-main">
                      <span className="wf-flow-node-number">{index + 1}</span>
                      <span className="wf-flow-node-name">
                        {step.name || t('workflow:stepName')}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'wf-flow-node-condition',
                        Boolean(conditions) && 'wf-flow-node-condition--rules',
                      )}
                    >
                      {conditionLabel}
                    </span>
                    <span className="wf-flow-node-state">{stateLabel}</span>
                  </article>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className={cn(wf.caption, 'px-1')}>
            {t('workflow:previewNoMatch')}
          </p>
        )}
      </div>
    </Card>
  );
}

export function WorkflowPreviewPane({
  workflow,
  formFields,
  directory = EMPTY_DIRECTORY,
  questionnaireForms = [],
  showReset = true,
  formTypeCode,
}: {
  name: string;
  description: string;
  workflow: MetadataWorkflow;
  formFields: FormField[];
  directory?: WorkflowDirectory;
  /** Kept for caller compatibility; step detail cards live on the editor panel. */
  questionnaireForms?: PreviewQuestionnaire[];
  showReset?: boolean;
  formTypeCode?: string;
}) {
  const { t } = useTranslation();
  const logicalFields = formFields.filter((f) => f.businessLogic && f.fieldKey);
  const [sample, setSample] = useState<Record<string, string>>(() =>
    Object.fromEntries(logicalFields.map((f) => [f.fieldKey!, ''])),
  );

  const samplePayload = useMemo(
    () => ({ ...sample }) as Record<string, unknown>,
    [sample],
  );

  const simulation = useMemo(
    () => simulateMetadataWorkflow(workflow, samplePayload),
    [workflow, samplePayload],
  );

  const definition = useMemo(
    () => compileMetadataForPreview(workflow, samplePayload),
    [workflow, samplePayload],
  );

  const validation = useMemo(() => validateWorkflow(definition), [definition]);

  const stepIssues = useMemo(
    () =>
      workflow.steps.flatMap((s) =>
        validateMetadataStep(s).map((issue) => ({
          step: s.name,
          ...issue,
        })),
      ),
    [workflow.steps],
  );

  return (
    <div className="clm-builder-content wf-preview-layout mx-auto w-full max-w-6xl">
      <SimulatedPathNodes
        workflow={workflow}
        formFields={formFields}
        directory={directory}
        steps={simulation.steps}
      />

      <Card className="wf-preview-card wf-preview-sample min-w-0 overflow-hidden">
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold">
                {t('workflow:previewSampleTitle')}
              </h4>
              <p className={wf.caption}>{t('workflow:previewSampleHint')}</p>
            </div>
            {showReset && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() =>
                  setSample(
                    Object.fromEntries(
                      logicalFields.map((f) => [f.fieldKey!, '']),
                    ),
                  )
                }
              >
                <ArrowPathIcon className={cn(wf.icon, 'me-1.5')} />
                {t('workflow:previewReset')}
              </Button>
            )}
          </div>
          {logicalFields.length ? (
            <div
              className={cn(
                'wf-preview-sample-fields',
                logicalFields.length > 8 && 'wf-preview-sample-fields--scroll',
              )}
              tabIndex={logicalFields.length > 8 ? 0 : undefined}
            >
              <div className="clm-form-grid clm-form-grid--2 gap-3">
                {logicalFields.map((f) => {
                  const fieldKey = f.fieldKey!;
                  const kind = sampleInputKind(f);
                  const options = selectOptionsForField(f);
                  const value = sample[fieldKey] ?? '';
                  const selectedLabel =
                    options.find((option) => option.value === value)?.label ||
                    value ||
                    `Select ${f.label || fieldKey}`;

                  return (
                    <div key={f.id} className="clm-field">
                      <WorkflowFieldLabel>
                        {f.label || fieldKey}
                      </WorkflowFieldLabel>
                      {kind === 'select' && options.length > 0 ? (
                        <Select
                          value={value}
                          onValueChange={(next) =>
                            setSample((prev) => ({
                              ...prev,
                              [fieldKey]: next,
                            }))
                          }
                        >
                          <SelectTrigger className={cn(wf.control, wf.input)}>
                            <SelectValue displayValue={selectedLabel} />
                          </SelectTrigger>
                          <SelectContent>
                            {options.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          type={valueInputType(f)}
                          className={cn(wf.control, wf.input)}
                          placeholder={`Enter ${f.label || fieldKey}`}
                          value={value}
                          onChange={(e) =>
                            setSample((prev) => ({
                              ...prev,
                              [fieldKey]: e.target.value,
                            }))
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className={wf.caption}>{t('workflow:previewNoFormFields')}</p>
          )}
        </div>
      </Card>

      <Card className="wf-preview-card wf-preview-steps min-w-0 overflow-hidden">
        <div className="space-y-3 p-4 sm:p-5">
          <div>
            <h4 className="text-sm font-semibold">
              {t('workflow:previewStepsTitle')}
            </h4>
            <p className={wf.caption}>{t('workflow:previewStepsHint')}</p>
          </div>
          <div className="space-y-2">
            {workflow.steps.map((step, index) => {
              const profile = workflowDesignerProfile(formTypeCode);
              const details = buildStepSegmentDetails(
                step,
                directory,
                questionnaireForms,
                profile.usesEvalActionLabels
                  ? {
                      approve: t('workflow:evaluate'),
                      reject: t('workflow:notRecommend'),
                      referback: t('workflow:requestClarification'),
                    }
                  : undefined,
              );
              const explanation = explainStepConditions(
                step,
                formFields,
                samplePayload,
              );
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
                  defaultOpen={!explanation.included}
                  className={cn(
                    'overflow-hidden rounded-xl border border-slate-300/80 bg-clm-surface shadow-sm dark:border-slate-700',
                    !step.enabled && 'opacity-60',
                  )}
                >
                  <CollapsibleTrigger
                    className={cn(
                      wf.ribbon,
                      'group w-full items-start gap-2 px-3 py-2.5 hover:bg-brand-hover/80 sm:items-center',
                    )}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-border/80 text-[11px] font-bold text-brand-ink/80 dark:bg-slate-800/65 dark:text-slate-200">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1 text-start">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold">
                          {step.name}
                        </span>
                        <span className="text-xs text-brand-muted">
                          {summary.role}
                        </span>
                        <span
                          className={cn(
                            'rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                            explanation.included
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
                          )}
                        >
                          {explanation.included
                            ? t('workflow:previewNodeIncluded')
                            : t('workflow:previewNodeExcluded')}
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
                        'mt-1 shrink-0 transition-transform group-data-[state=open]:rotate-180 sm:mt-0',
                      )}
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="border-t border-brand-border px-3 pb-3 pt-2">
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div className="wf-preview-segment">
                        <dt className="wf-preview-segment-title">
                          {t('workflow:sectionRole')}
                        </dt>
                        <dd>
                          <PreviewDetailList items={details.role} />
                        </dd>
                      </div>
                      <div className="wf-preview-segment sm:col-span-2">
                        <dt className="wf-preview-segment-title">
                          {t('workflow:sectionConditions')}
                        </dt>
                        <dd>
                          <ConditionEvaluation explanation={explanation} />
                        </dd>
                      </div>
                      <div className="wf-preview-segment">
                        <dt className="wf-preview-segment-title">
                          {t('workflow:sectionAction')}
                        </dt>
                        <dd>
                          <PreviewDetailList items={details.action} />
                        </dd>
                      </div>
                      <div className="wf-preview-segment">
                        <dt className="wf-preview-segment-title">
                          {t('workflow:sectionDelivery')}
                        </dt>
                        <dd>
                          <PreviewDetailList items={details.delivery} />
                        </dd>
                      </div>
                    </dl>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}
          </div>
        </div>
      </Card>

      {(validation.issues.length > 0 || stepIssues.length > 0) && (
        <Card
          className={cn(
            'wf-preview-validation',
            'wf-preview-card',
            validation.valid && stepIssues.length === 0
              ? 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'
              : 'border-danger/30 bg-danger/5',
          )}
        >
          <div className="space-y-2 p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <ExclamationTriangleIcon
                className={cn(
                  'h-5 w-5',
                  validation.valid ? 'text-amber-600' : 'text-danger',
                )}
              />
              <h4 className="text-sm font-semibold">
                {t('workflow:previewValidation')}
              </h4>
              <HelpTip text={t('workflow:previewValidationHint')} />
            </div>
            <ul className="space-y-1 text-sm">
              {stepIssues.map((issue, i) => (
                <li
                  key={`s-${i}`}
                  className="flex items-start gap-2 text-amber-800 dark:text-amber-200"
                >
                  <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <span className="font-medium">{issue.step}: </span>
                    {issue.message}
                  </span>
                </li>
              ))}
              {validation.issues.map((issue, i) => (
                <li
                  key={`v-${i}`}
                  className={cn(
                    'flex items-start gap-2',
                    issue.level === 'error'
                      ? 'text-danger'
                      : 'text-amber-700 dark:text-amber-300',
                  )}
                >
                  {issue.level === 'error' ? (
                    <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  {issue.message}
                </li>
              ))}
            </ul>
          </div>
        </Card>
      )}
    </div>
  );
}
