import { useEffect } from 'react';
import {
  syncStepActionCompileFields,
  validateMetadataStep,
  type GroupApproverMode,
  type MetadataWorkflowStep,
  type SlaDurationUnit,
  type SlaMissAction,
  type StepActionConfig,
  type StepAutomation,
} from '@clm/workflow';
import { useTranslation } from '@clm/language';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../features/form-builder/ui/collapsible.js';
import { Button } from '../../features/form-builder/ui/button.js';
import { Input } from '../../features/form-builder/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../../features/form-builder/ui/select.js';
import { Switch } from '../../features/form-builder/ui/switch.js';
import { Checkbox } from '../../features/form-builder/ui/checkbox.js';
import type { FormField } from '../../features/form-builder/lib/form-types.js';
import type {
  FormListItem,
  WorkflowDirectory,
} from '../../lib/workflow-setups-api.js';
import {
  StepConditionsEditor,
  emptyConditions,
} from './StepConditionsEditor.js';
import { StepRoleScopeEditor, isReportingManagerRoleCode, withReportingManagerScope, withoutReportingManagerScope } from './StepRoleScopeEditor.js';
import {
  formRuleCount,
  isReportingManagerAttr,
} from './condition-attrs.js';
import {
  ChoiceCards,
  EmbossedToggle,
  HelpTip,
  SelectOptionText,
  StepConfigBlock,
  ToggleSetting,
  WorkflowFieldLabel,
  wf,
} from './workflow-ui.js';
import {
  ArrowUturnLeftIcon,
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  BellAlertIcon,
  CheckBadgeIcon,
  ChevronDownIcon,
  FunnelIcon,
  HandRaisedIcon,
  PencilSquareIcon,
  UserGroupIcon,
  UserPlusIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import { cn } from '../../features/form-builder/lib/utils.js';
import type { WorkflowDesignerProfile } from './lib/workflow-form-type-profile.js';

export function defaultOpenSections(_step: MetadataWorkflowStep): string[] {
  return ['role'];
}

function patchAutomation(
  step: MetadataWorkflowStep,
  patch: Partial<StepAutomation>,
): MetadataWorkflowStep {
  return {
    ...step,
    automation: { ...step.automation, ...patch },
  };
}

function patchAction(
  step: MetadataWorkflowStep,
  patch: Partial<StepActionConfig>,
): MetadataWorkflowStep {
  return syncStepActionCompileFields({
    ...step,
    action: {
      ...step.action,
      ...patch,
      delegation:
        patch.delegation !== undefined
          ? { ...step.action?.delegation, ...patch.delegation }
          : step.action?.delegation,
      approve:
        patch.approve !== undefined
          ? { ...step.action?.approve, ...patch.approve }
          : step.action?.approve,
      reject:
        patch.reject !== undefined
          ? { ...step.action?.reject, ...patch.reject }
          : step.action?.reject,
      referback:
        patch.referback !== undefined
          ? { ...step.action?.referback, ...patch.referback }
          : step.action?.referback,
    },
  });
}

/** One sidebar-aligned highlight keeps segment identity calm and consistent. */
const SECTION_THEME = {
  rail: 'border-s-blue-600',
  headerOpen: 'bg-slate-100/90 dark:bg-slate-800/65',
  iconOpen:
    'bg-blue-600/15 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200',
  content: 'bg-slate-50/70 dark:bg-slate-950/30',
} as const;

/** System roles that must not appear in the workflow step role picker. */
const WORKFLOW_ROLE_LIST_EXCLUDED = new Set([
  'vendor',
  'requestor',
  'delegate_user',
  'contract_requestor'
]);

const SECTION_ICONS = {
  role: UserGroupIcon,
  conditions: FunnelIcon,
  action: CheckBadgeIcon,
  delivery: BellAlertIcon,
} as const;

type SectionId = keyof typeof SECTION_ICONS;

function normalizeSectionId(id: string): string {
  if (id === 'doer') return 'role';
  if (id === 'notifications' || id === 'esign') return 'delivery';
  return id;
}

/**
 * Step editor segments:
 * Role → directory role + department scope
 * Conditions → form field rules only
 * Action → delegation / approve / reject / referback
 * Delivery → Notifications | E-Sign (2-column)
 */
export function MetadataStepEditor({
  step,
  onChange,
  formFields,
  directory,
  questionnaireForms,
  usedRoleCodes,
  openSections,
  onOpenSectionsChange,
  profile,
}: {
  step: MetadataWorkflowStep;
  onChange: (step: MetadataWorkflowStep) => void;
  formFields: FormField[];
  directory: WorkflowDirectory;
  /** Published questionnaire form templates for approve/reject questionnaire pickers. */
  questionnaireForms: FormListItem[];
  /** Role codes already taken by other steps (current step's code is excluded by caller). */
  usedRoleCodes?: string[];
  openSections: string[];
  onOpenSectionsChange: (sections: string[]) => void;
  profile: WorkflowDesignerProfile;
}) {
  const { t } = useTranslation();

  function toggleSection(id: string) {
    const normalized = openSections
      .map(normalizeSectionId)
      .filter((s, i, arr) => arr.indexOf(s) === i);
    onOpenSectionsChange(
      normalized.includes(id)
        ? normalized.filter((s) => s !== id)
        : [...normalized, id],
    );
  }

  const action = step.action ?? {};
  const auto = step.automation ?? {};
  const signOn = !!auto.digitalSign;
  const rmRoleLocked = isReportingManagerRoleCode(
    step.approverConfig.roleCode,
  );
  const reportingManagerOn =
    rmRoleLocked ||
    (step.includeWhen?.rules ?? []).some((r) =>
      isReportingManagerAttr(r.attribute),
    );

  // Load / lock: role reporting_manager ⇒ RM scope on, department off.
  useEffect(() => {
    if (!rmRoleLocked) return;
    const group = step.includeWhen ?? emptyConditions();
    const hasRm = group.rules.some((r) => isReportingManagerAttr(r.attribute));
    const hasDept = group.rules.some(
      (r) =>
        r.attribute === 'system.department_specific_approval' ||
        r.attribute === 'system.department',
    );
    if (hasRm && !hasDept) return;

    const includeWhen = withReportingManagerScope(group);
    if (
      step.action?.approve?.groupApprover &&
      step.action.approve.groupApprover !== 'anyone'
    ) {
      onChange(
        patchAction(
          { ...step, includeWhen },
          {
            approve: {
              ...step.action?.approve,
              groupApprover: 'anyone',
            },
          },
        ),
      );
      return;
    }
    onChange({ ...step, includeWhen });
  }, [rmRoleLocked, step.id]);

  const ruleCount = formRuleCount(step.includeWhen);
  const delegationOn = !!action.delegation?.enabled;
  const referbackOn = !!action.referback?.enabled;
  const slaOn = !!action.approve?.slaEnabled;
  const issues = validateMetadataStep(step);

  const taken = new Set(
    (usedRoleCodes ?? []).map((c) => c.trim().toUpperCase()).filter(Boolean),
  );
  const currentRole = step.approverConfig.roleCode?.trim().toUpperCase() ?? '';
  const availableRoles = directory.roles.filter((r) => {
    const code = r.code.trim().toUpperCase();
    if (currentRole && code === currentRole) return true;
    if (WORKFLOW_ROLE_LIST_EXCLUDED.has(r.code.trim().toLowerCase())) {
      return false;
    }
    return !taken.has(code);
  });

  const roleLabel =
    directory.roles.find((r) => r.code === step.approverConfig.roleCode)
      ?.label ?? step.approverConfig.roleCode;

  const formTemplates: { id: string; title: string }[] =
    questionnaireForms.map((f) => ({
      id: f.id,
      title: f.title,
    }));

  function formTemplateLabel(id: string | undefined) {
    if (!id) return undefined;
    return formTemplates.find((f) => f.id === id)?.title;
  }

  const notifyHint = t('workflow:hintMailOn');

  const actionTags = [
    delegationOn ? t('workflow:hintDelegation') : null,
    referbackOn ? t('workflow:hintReferback') : null,
    action.reject?.endEntireFlow === false || step.stopOnReject === false
      ? t('workflow:hintReturnSubmitter')
      : t('workflow:hintEndOnReject'),
  ].filter((tag): tag is string => !!tag);

  const sections: {
    id: SectionId;
    label: string;
    tags: string[];
    blurb: string;
  }[] = [
    {
      id: 'role',
      label: t('workflow:sectionRole'),
      tags: [roleLabel || t('workflow:selectRole')],
      blurb: t('workflow:sectionRoleHint'),
    },
    {
      id: 'conditions',
      label: t('workflow:sectionConditions'),
      tags: [
        ruleCount
          ? t('workflow:hintRules', { count: ruleCount })
          : t('workflow:hintAlways'),
      ],
      blurb: t('workflow:sectionConditionsHint'),
    },
    {
      id: 'action',
      label: t('workflow:sectionAction'),
      tags: actionTags.length ? actionTags : [t('workflow:hintAction')],
      blurb: t('workflow:sectionActionHint'),
    },
    {
      id: 'delivery',
      label: t('workflow:sectionDelivery'),
      tags: [
        notifyHint,
        signOn ? t('workflow:hintSignOn') : t('workflow:hintEsignOff'),
      ],
      blurb: t('workflow:sectionDeliveryHint'),
    },
  ];

  const openSet = new Set(openSections.map(normalizeSectionId));
  const allSegmentsOpen = sections.every((section) => openSet.has(section.id));

  return (
    <div className="wf-step-editor overflow-hidden rounded-xl">
      <div
        className={cn(
          wf.ribbon,
          'border-b border-brand-border bg-brand-hover/80',
        )}
      >
        <Input
          className={cn(wf.control, wf.input, 'min-w-0 flex-1 font-semibold')}
          placeholder={t('workflow:stepName')}
          value={step.name}
          onChange={(e) => onChange({ ...step, name: e.target.value })}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 shrink-0 p-0"
          aria-label={t(
            `workflow:${allSegmentsOpen ? 'collapseAll' : 'expandAll'}`,
          )}
          title={t(`workflow:${allSegmentsOpen ? 'collapseAll' : 'expandAll'}`)}
          onClick={() =>
            onOpenSectionsChange(
              allSegmentsOpen ? [] : sections.map((section) => section.id),
            )
          }
        >
          {allSegmentsOpen ? (
            <ArrowsPointingInIcon className={wf.icon} />
          ) : (
            <ArrowsPointingOutIcon className={wf.icon} />
          )}
        </Button>
        <label className={cn('flex shrink-0 items-center gap-1.5', wf.caption)}>
          <Switch
            checked={step.enabled}
            onCheckedChange={(enabled) => onChange({ ...step, enabled })}
          />
          {t('workflow:enabled')}
        </label>
      </div>

      <div className="wf-segment-stack">
        {sections.map((section) => {
          const open = openSet.has(section.id);
          const Icon = SECTION_ICONS[section.id];
          const theme = SECTION_THEME;
          return (
            <Collapsible
              key={section.id}
              open={open}
              onOpenChange={() => toggleSection(section.id)}
              className={cn(
                'wf-segment overflow-hidden border-s-[3px]',
                theme.rail,
              )}
            >
              <CollapsibleTrigger
                className={cn(
                  wf.ribbon,
                  'w-full transition-colors duration-150',
                  open ? theme.headerOpen : 'hover:bg-brand-hover/80',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors',
                    open ? theme.iconOpen : 'bg-brand-hover text-brand-muted',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className={cn(wf.title, 'font-semibold')}>
                    {section.label}
                  </span>
                  <HelpTip text={section.blurb} />
                  <span className="ms-auto flex min-w-0 flex-wrap justify-end gap-1">
                    {section.tags.map((tag) => (
                      <span
                        key={tag}
                        className="max-w-40 truncate rounded-md bg-brand-hover px-1.5 py-0.5 text-[10px] font-medium text-brand-ink/70 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </span>
                </span>
                <ChevronDownIcon
                  className={cn(
                    wf.chevron,
                    'transition-transform duration-200',
                    open && 'rotate-180',
                  )}
                />
              </CollapsibleTrigger>
              <CollapsibleContent
                className={cn(
                  'border-t border-brand-border px-2.5 py-2',
                  theme.content,
                )}
              >
                {section.id === 'role' && (
                  <div className="space-y-3">
                    <div className="clm-field">
                      <WorkflowFieldLabel hint={t('workflow:roleHint')}>
                        {t('workflow:role')}
                      </WorkflowFieldLabel>
                      <Select
                        value={step.approverConfig.roleCode ?? ''}
                        onValueChange={(roleCode) => {
                          const role = directory.roles.find(
                            (r) => r.code === roleCode,
                          );
                          const nextRm = isReportingManagerRoleCode(roleCode);
                          let includeWhen =
                            step.includeWhen ?? emptyConditions();
                          if (nextRm) {
                            includeWhen = withReportingManagerScope(includeWhen);
                          } else {
                            // Any non-RM role clears RM scope (checkbox is disabled).
                            includeWhen =
                              withoutReportingManagerScope(includeWhen);
                          }
                          const next = {
                            ...step,
                            approverType: 'role' as const,
                            approverConfig: {
                              roleCode,
                              roleId: role?.id,
                            },
                            includeWhen,
                          };
                          if (
                            nextRm &&
                            next.action?.approve?.groupApprover &&
                            next.action.approve.groupApprover !== 'anyone'
                          ) {
                            onChange(
                              patchAction(next, {
                                approve: {
                                  ...next.action?.approve,
                                  groupApprover: 'anyone',
                                },
                              }),
                            );
                            return;
                          }
                          onChange(next);
                        }}
                      >
                        <SelectTrigger className={wf.control}>
                          <SelectValue
                            placeholder={t('workflow:selectRole')}
                            displayValue={roleLabel || undefined}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectLabel>{t('workflow:roleOptions')}</SelectLabel>
                          {availableRoles.map((r) => (
                            <SelectItem key={r.code} value={r.code}>
                              <SelectOptionText
                                title={r.label}
                                description={r.code}
                              />
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <StepRoleScopeEditor
                      lockedToReportingManager={rmRoleLocked}
                      reportingManagerDisabled={
                        !!step.approverConfig.roleCode && !rmRoleLocked
                      }
                      group={step.includeWhen ?? emptyConditions()}
                      onChange={(includeWhen) => {
                        const rmOn = includeWhen.rules.some((r) =>
                          isReportingManagerAttr(r.attribute),
                        );
                        if (
                          rmOn &&
                          step.action?.approve?.groupApprover &&
                          step.action.approve.groupApprover !== 'anyone'
                        ) {
                          onChange(
                            patchAction(
                              { ...step, includeWhen },
                              {
                                approve: {
                                  ...step.action?.approve,
                                  groupApprover: 'anyone',
                                },
                              },
                            ),
                          );
                          return;
                        }
                        onChange({ ...step, includeWhen });
                      }}
                    />
                  </div>
                )}

                {section.id === 'conditions' && (
                  <div
                    className={cn(
                      profile.disableAddRule &&
                        'pointer-events-none opacity-60',
                    )}
                    aria-disabled={profile.disableAddRule || undefined}
                  >
                    <StepConditionsEditor
                      group={step.includeWhen ?? emptyConditions()}
                      onChange={(includeWhen) =>
                        onChange({ ...step, includeWhen })
                      }
                      formFields={formFields}
                      disabled={profile.disableAddRule}
                    />
                  </div>
                )}

                {section.id === 'action' && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <StepConfigBlock
                        accent="info"
                        icon={<UserPlusIcon className={wf.icon} />}
                        title={t('workflow:delegation')}
                        description={t('workflow:delegationHint')}
                        locked={profile.lockDelegationBlock}
                        headerRight={
                          <Checkbox
                            checked={delegationOn}
                            disabled={
                              profile.disableDelegationToggle ||
                              profile.lockDelegationBlock
                            }
                            onCheckedChange={(enabled) =>
                              onChange(
                                patchAction(step, {
                                  delegation: { enabled },
                                }),
                              )
                            }
                          />
                        }
                      />

                      <StepConfigBlock
                        accent="success"
                        icon={<HandRaisedIcon className={wf.icon} />}
                        title={t(
                          profile.usesEvalActionLabels
                            ? 'workflow:evaluate'
                            : 'workflow:approve',
                        )}
                        description={t(
                          profile.usesEvalActionLabels
                            ? 'workflow:evaluateHint'
                            : 'workflow:approveHint',
                        )}
                      >
                        <div className="flex flex-col gap-1.5">
                          <ToggleSetting
                            accent="success"
                            checked={slaOn}
                            disabled={signOn || profile.disableApproveOptions}
                            onCheckedChange={(slaEnabled) => {
                              const next = patchAction(step, {
                                approve: {
                                  ...action.approve,
                                  slaEnabled,
                                  slaDuration: slaEnabled
                                    ? (action.approve?.slaDuration ??
                                      action.approve?.slaHours ??
                                      48)
                                    : action.approve?.slaDuration,
                                  slaUnit: slaEnabled
                                    ? (action.approve?.slaUnit ?? 'hours')
                                    : action.approve?.slaUnit,
                                  onSlaMiss: slaEnabled
                                    ? (action.approve?.onSlaMiss ??
                                      'escalate_reporting_manager')
                                    : undefined,
                                },
                              });
                              onChange(
                                slaEnabled
                                  ? patchAutomation(next, {
                                      digitalSign: false,
                                      witness: undefined,
                                    })
                                  : next,
                              );
                            }}
                            title={t('workflow:slaEnabled')}
                            description={t('workflow:slaEnabledHint')}
                          />
                          {signOn ? (
                            <p
                              role="status"
                              className="rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-[11px] leading-snug text-brand-ink/80"
                            >
                              {t('workflow:esignDisablesSlaInfo')}
                            </p>
                          ) : null}
                          {slaOn && (
                            <div className="ms-5 grid grid-cols-2 gap-1.5 border-s-2 border-success/25 ps-2">
                              <div className="clm-field">
                                <WorkflowFieldLabel
                                  hint={t('workflow:slaDurationHint')}
                                >
                                  {t('workflow:slaDuration')}
                                </WorkflowFieldLabel>
                                <Input
                                  type="number"
                                  min={1}
                                  disabled={profile.disableApproveOptions}
                                  className={cn(wf.control, wf.input)}
                                  value={
                                    action.approve?.slaDuration ??
                                    action.approve?.slaHours ??
                                    48
                                  }
                                  onChange={(e) =>
                                    onChange(
                                      patchAction(step, {
                                        approve: {
                                          ...action.approve,
                                          slaEnabled: true,
                                          slaDuration:
                                            Number(e.target.value) || 1,
                                        },
                                      }),
                                    )
                                  }
                                />
                              </div>
                              <div className="clm-field">
                                <WorkflowFieldLabel>
                                  {t('workflow:slaUnit')}
                                </WorkflowFieldLabel>
                                <Select
                                  value={action.approve?.slaUnit ?? 'hours'}
                                  onValueChange={(slaUnit) =>
                                    onChange(
                                      patchAction(step, {
                                        approve: {
                                          ...action.approve,
                                          slaEnabled: true,
                                          slaUnit: slaUnit as SlaDurationUnit,
                                        },
                                      }),
                                    )
                                  }
                                >
                                  <SelectTrigger className={wf.control}>
                                    <SelectValue
                                      displayValue={
                                        (action.approve?.slaUnit ?? 'hours') ===
                                        'days'
                                            ? t('workflow:slaUnitDays')
                                            : t('workflow:slaUnitHours')
                                      }
                                    />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="hours">
                                      {t('workflow:slaUnitHours')}
                                    </SelectItem>
                                    <SelectItem value="days">
                                      {t('workflow:slaUnitDays')}
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="clm-field col-span-2">
                                <WorkflowFieldLabel
                                  hint={t('workflow:slaMissEscalateHint')}
                                >
                                  {t('workflow:onSlaMiss')}
                                </WorkflowFieldLabel>
                                <ChoiceCards
                                  accent="info"
                                  value={
                                    (action.approve?.onSlaMiss ??
                                      'escalate_reporting_manager') as SlaMissAction
                                  }
                                  onChange={(onSlaMiss) =>
                                    onChange(
                                      patchAction(step, {
                                        approve: {
                                          ...action.approve,
                                          slaEnabled: true,
                                          onSlaMiss,
                                        },
                                      }),
                                    )
                                  }
                                  options={[
                                    {
                                      value: 'auto_approve',
                                      label: t('workflow:slaMissAutoApprove'),
                                      description: t(
                                        'workflow:slaMissAutoApproveHint',
                                      ),
                                    },
                                    {
                                      value: 'escalate_reporting_manager',
                                      label: t('workflow:slaMissEscalate'),
                                      description: t(
                                        'workflow:slaMissEscalateHint',
                                      ),
                                    },
                                  ]}
                                />
                              </div>
                            </div>
                          )}

                          <div className="clm-field">
                            <WorkflowFieldLabel
                              hint={t('workflow:groupApproverHint')}
                            >
                              {t('workflow:groupApprover')}
                            </WorkflowFieldLabel>
                            <ChoiceCards
                              accent="success"
                              columns={3}
                              value={
                                (reportingManagerOn
                                  ? 'anyone'
                                  : (action.approve?.groupApprover ??
                                    'anyone')) as GroupApproverMode
                              }
                              onChange={(groupApprover) =>
                                onChange(
                                  patchAction(step, {
                                    approve: {
                                      ...action.approve,
                                      groupApprover,
                                    },
                                  }),
                                )
                              }
                              options={[
                                {
                                  value: 'anyone',
                                  label: t('workflow:groupAnyone'),
                                  description: t('workflow:groupAnyoneHint'),
                                  disabled: profile.disableApproveOptions,
                                },
                                {
                                  value: 'everyone',
                                  label: t('workflow:groupEveryone'),
                                  description: t('workflow:groupEveryoneHint'),
                                  disabled:
                                    reportingManagerOn ||
                                    profile.disableApproveOptions,
                                },
                                {
                                  value: 'majority',
                                  label: t('workflow:groupMajority'),
                                  description: t('workflow:groupMajorityHint'),
                                  disabled:
                                    reportingManagerOn ||
                                    profile.disableApproveOptions,
                                },
                              ]}
                            />
                          </div>

                          <div className="grid gap-1.5 sm:grid-cols-2">
                            <ToggleSetting
                              accent="success"
                              checked={!!action.approve?.commentsRequired}
                              disabled={profile.disableApproveOptions}
                              onCheckedChange={(commentsRequired) =>
                                onChange(
                                  patchAction(step, {
                                    approve: {
                                      ...action.approve,
                                      commentsRequired,
                                    },
                                  }),
                                )
                              }
                              title={t('workflow:commentsRequired')}
                              description={t('workflow:commentsRequiredHint')}
                            />
                            <ToggleSetting
                              accent="primary"
                              checked={!!action.approve?.questionnaireRequired}
                              disabled={profile.disableApproveOptions}
                              onCheckedChange={(questionnaireRequired) =>
                                onChange(
                                  patchAction(step, {
                                    approve: {
                                      ...action.approve,
                                      questionnaireRequired,
                                      questionnaireFormId: questionnaireRequired
                                        ? action.approve?.questionnaireFormId
                                        : undefined,
                                    },
                                  }),
                                )
                              }
                              title={t('workflow:questionnaireRequired')}
                              description={t(
                                'workflow:questionnaireRequiredHint',
                              )}
                            />
                          </div>
                          {action.approve?.questionnaireRequired && (
                            <div className="clm-field ms-5 border-s-2 border-primary/20 ps-2">
                              <WorkflowFieldLabel
                                hint={t('workflow:questionnaireFormHint')}
                              >
                                {t('workflow:questionnaireForm')}
                              </WorkflowFieldLabel>
                              <Select
                                value={
                                  action.approve?.questionnaireFormId ?? ''
                                }
                                onValueChange={(questionnaireFormId) =>
                                  onChange(
                                    patchAction(step, {
                                      approve: {
                                        ...action.approve,
                                        questionnaireFormId,
                                      },
                                    }),
                                  )
                                }
                              >
                                <SelectTrigger className={wf.control}>
                                  <SelectValue
                                    placeholder={t(
                                      'workflow:selectFormTemplate',
                                    )}
                                    displayValue={formTemplateLabel(
                                      action.approve?.questionnaireFormId,
                                    )}
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectLabel>
                                    {t('workflow:formTemplatesList')}
                                  </SelectLabel>
                                  {formTemplates.map((f) => (
                                    <SelectItem key={f.id} value={f.id}>
                                      <SelectOptionText title={f.title} />
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                      </StepConfigBlock>
                    </div>

                    <div className="flex flex-col gap-2">
                      <StepConfigBlock
                        accent="danger"
                        icon={<XCircleIcon className={wf.icon} />}
                        title={t(
                          profile.usesEvalActionLabels
                            ? 'workflow:notRecommend'
                            : 'workflow:reject',
                        )}
                        description={t(
                          profile.usesEvalActionLabels
                            ? 'workflow:notRecommendHint'
                            : 'workflow:rejectHint',
                        )}
                        locked={profile.lockRejectBlock}
                      >
                        <div className="flex flex-col gap-1.5">
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            <ToggleSetting
                              accent="danger"
                              checked={!!action.reject?.commentsRequired}
                              disabled={profile.disableRejectOptions}
                              onCheckedChange={(commentsRequired) =>
                                onChange(
                                  patchAction(step, {
                                    reject: {
                                      ...action.reject,
                                      commentsRequired,
                                    },
                                  }),
                                )
                              }
                              title={t('workflow:commentsRequired')}
                              description={t('workflow:commentsRequiredHint')}
                            />
                            <ToggleSetting
                              accent="primary"
                              checked={!!action.reject?.questionnaireRequired}
                              disabled={profile.disableRejectOptions}
                              onCheckedChange={(questionnaireRequired) =>
                                onChange(
                                  patchAction(step, {
                                    reject: {
                                      ...action.reject,
                                      questionnaireRequired,
                                      questionnaireFormId: questionnaireRequired
                                        ? action.reject?.questionnaireFormId
                                        : undefined,
                                    },
                                  }),
                                )
                              }
                              title={t('workflow:questionnaireRequired')}
                              description={t(
                                'workflow:questionnaireRequiredHint',
                              )}
                            />
                          </div>
                          {action.reject?.questionnaireRequired && (
                            <div className="clm-field ms-5 border-s-2 border-danger/25 ps-2">
                              <WorkflowFieldLabel
                                hint={t('workflow:questionnaireFormHint')}
                              >
                                {t('workflow:questionnaireForm')}
                              </WorkflowFieldLabel>
                              <Select
                                value={action.reject?.questionnaireFormId ?? ''}
                                onValueChange={(questionnaireFormId) =>
                                  onChange(
                                    patchAction(step, {
                                      reject: {
                                        ...action.reject,
                                        questionnaireFormId,
                                      },
                                    }),
                                  )
                                }
                              >
                                <SelectTrigger className={wf.control}>
                                  <SelectValue
                                    placeholder={t(
                                      'workflow:selectFormTemplate',
                                    )}
                                    displayValue={formTemplateLabel(
                                      action.reject?.questionnaireFormId,
                                    )}
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectLabel>
                                    {t('workflow:formTemplatesList')}
                                  </SelectLabel>
                                  {formTemplates.map((f) => (
                                    <SelectItem key={f.id} value={f.id}>
                                      <SelectOptionText title={f.title} />
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                      </StepConfigBlock>

                      <StepConfigBlock
                        accent="warning"
                        icon={<ArrowUturnLeftIcon className={wf.icon} />}
                        title={t(
                          profile.usesEvalActionLabels
                            ? 'workflow:requestClarification'
                            : 'workflow:referback',
                        )}
                        description={t(
                          profile.usesEvalActionLabels
                            ? 'workflow:requestClarificationHint'
                            : 'workflow:referbackHint',
                        )}
                        locked={profile.lockReferbackBlock}
                      >
                        <div className="flex flex-col gap-1.5">
                          <ToggleSetting
                            accent="warning"
                            checked={referbackOn}
                            disabled={profile.lockReferbackBlock}
                            onCheckedChange={(enabled) =>
                              onChange(
                                patchAction(step, {
                                  referback: {
                                    ...action.referback,
                                    enabled,
                                    resumeMode:
                                      action.referback?.resumeMode ?? 'resume',
                                  },
                                }),
                              )
                            }
                            title={t('workflow:referbackToRequestor')}
                            description={t('workflow:referbackToRequestorHint')}
                          />
                          {referbackOn && (
                            <>
                              <div className="clm-field ms-5 border-s-2 border-amber-400/40 ps-2">
                                <WorkflowFieldLabel
                                  hint={t('workflow:referbackResumeHint')}
                                >
                                  {t('workflow:referbackResumeMode')}
                                </WorkflowFieldLabel>
                                <EmbossedToggle
                                  aria-label={t('workflow:referbackResumeMode')}
                                  disabled={profile.lockResumeToResume}
                                  value={
                                    (profile.lockResumeToResume
                                      ? 'resume'
                                      : (action.referback?.resumeMode ??
                                        'resume')) as 'resume' | 'restart'
                                  }
                                  onChange={(resumeMode) =>
                                    onChange(
                                      patchAction(step, {
                                        referback: {
                                          ...action.referback,
                                          enabled: true,
                                          resumeMode,
                                        },
                                      }),
                                    )
                                  }
                                  options={[
                                    {
                                      value: 'resume',
                                      label: t('workflow:referbackResume'),
                                      description: t(
                                        'workflow:referbackResumeHint',
                                      ),
                                    },
                                    {
                                      value: 'restart',
                                      label: t('workflow:referbackRestart'),
                                      description: t(
                                        'workflow:referbackRestartHint',
                                      ),
                                    },
                                  ]}
                                />
                              </div>
                              <ToggleSetting
                                accent="warning"
                                checked={!!action.referback?.commentsRequired}
                                onCheckedChange={(commentsRequired) =>
                                  onChange(
                                    patchAction(step, {
                                      referback: {
                                        ...action.referback,
                                        enabled: true,
                                        commentsRequired,
                                      },
                                    }),
                                  )
                                }
                                title={t('workflow:commentsRequired')}
                                description={t('workflow:commentsRequiredHint')}
                              />
                            </>
                          )}
                        </div>
                      </StepConfigBlock>
                    </div>
                  </div>
                )}

                {section.id === 'delivery' && (
                  <div
                    className={cn(
                      'grid gap-3 sm:grid-cols-2 sm:gap-4',
                      profile.disableDeliverySection &&
                        'pointer-events-none opacity-60',
                    )}
                    aria-disabled={
                      profile.disableDeliverySection || undefined
                    }
                  >
                    <div className="space-y-2 rounded-md border border-slate-200 bg-clm-surface p-2.5 shadow-sm dark:border-slate-700">
                      <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                        <BellAlertIcon className={wf.icon} />
                        <p className={cn(wf.title, 'font-semibold')}>
                          {t('workflow:sectionNotifications')}
                        </p>
                        <HelpTip
                          text={t('workflow:sectionNotificationsHint')}
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <ToggleSetting
                          accent="info"
                          checked
                          disabled
                          onCheckedChange={() => undefined}
                          title={t('workflow:notifyRequestor')}
                          description={t('workflow:notifyRequestorHint')}
                        />
                        <ToggleSetting
                          accent="info"
                          checked
                          disabled
                          onCheckedChange={() => undefined}
                          title={t('workflow:notifyNextLevel')}
                          description={t('workflow:notifyNextLevelHint')}
                        />
                      </div>
                    </div>

                    <div className="space-y-2 rounded-md border border-slate-300/80 bg-clm-surface p-2.5 shadow-sm dark:border-slate-700">
                      <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                        <PencilSquareIcon className={wf.icon} />
                        <p className={cn(wf.title, 'font-semibold')}>
                          {t('workflow:sectionEsign')}
                        </p>
                        <HelpTip text={t('workflow:sectionEsignHint')} />
                      </div>
                      <div className="flex flex-col gap-2">
                        {slaOn ? (
                          <p
                            role="status"
                            className="rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-[11px] leading-snug text-brand-ink/80"
                          >
                            {t('workflow:slaDisablesEsignInfo')}
                          </p>
                        ) : null}
                        <ToggleSetting
                          accent="primary"
                          checked={signOn}
                          disabled={slaOn || profile.disableEsign}
                          onCheckedChange={(digitalSign) => {
                            const next = patchAutomation(step, {
                              digitalSign,
                              witness: digitalSign
                                ? !!auto.witness
                                : undefined,
                            });
                            onChange(
                              digitalSign
                                ? patchAction(next, {
                                    approve: {
                                      ...next.action?.approve,
                                      slaEnabled: false,
                                      onSlaMiss: undefined,
                                    },
                                  })
                                : next,
                            );
                          }}
                          title={t('workflow:esignRequired')}
                          description={t('workflow:esignHint')}
                        />
                        {signOn && !slaOn && !profile.disableEsign ? (
                          <ToggleSetting
                            accent="primary"
                            checked={!!auto.witness}
                            onCheckedChange={(witness) =>
                              onChange(patchAutomation(step, { witness }))
                            }
                            title={t('workflow:esignWitness')}
                            description={t('workflow:esignWitnessHint')}
                          />
                        ) : null}
                      </div>
                    </div>
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>

      {issues.length > 0 && (
        <ul className="space-y-1 border-t border-warning/30 bg-warning/5 px-3 py-2 text-[11px] leading-snug text-warning-700">
          {issues.map((issue) => (
            <li key={issue.code}>{issue.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
