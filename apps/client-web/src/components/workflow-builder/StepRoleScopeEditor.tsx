import type { WorkflowRuleGroup } from '@clm/workflow';
import { createRuleGroup } from '@clm/workflow';
import { useTranslation } from '@clm/language';
import { Checkbox } from '../../features/form-builder/ui/checkbox.js';
import { HelpTip, WorkflowFieldLabel } from './workflow-ui.js';
import {
  ATTR_DEPARTMENT,
  ATTR_REPORTING_MANAGER,
  findRule,
  isDepartmentAttr,
  isFormAttr,
  isReportingManagerAttr,
  newRuleId,
} from './condition-attrs.js';
import { cn } from '../../features/form-builder/lib/utils.js';

export function isReportingManagerRoleCode(roleCode: string | null | undefined) {
  return roleCode?.trim().toLowerCase() === 'reporting_manager';
}

/** Force RM scope on (clear department). Keeps form-field rules. */
export function withReportingManagerScope(
  group: WorkflowRuleGroup,
): WorkflowRuleGroup {
  const form = group.rules.filter((r) => isFormAttr(r.attribute));
  const other = group.rules.filter(
    (r) =>
      !isFormAttr(r.attribute) &&
      !isDepartmentAttr(r.attribute) &&
      !isReportingManagerAttr(r.attribute),
  );
  const existing = findRule(group.rules, (r) =>
    isReportingManagerAttr(r.attribute),
  );
  return {
    ...group,
    match: group.match ?? 'all',
    rules: [
      ...other,
      {
        id: existing?.id ?? newRuleId(),
        attribute: ATTR_REPORTING_MANAGER,
        operator: 'equals',
        value: String(existing?.value ?? '1'),
      },
      ...form,
    ],
  };
}

/** Drop RM scope rule; keeps department + form rules. */
export function withoutReportingManagerScope(
  group: WorkflowRuleGroup,
): WorkflowRuleGroup {
  return {
    ...group,
    match: group.match ?? 'all',
    rules: group.rules.filter((r) => !isReportingManagerAttr(r.attribute)),
  };
}

/**
 * Role-scope flags stored on includeWhen (alongside form-field conditions).
 * Reporting-manager checkbox is kept; L1/L2/L3 level dropdown is not shown.
 * When roleCode is reporting_manager, both scope checkboxes are locked.
 * When any other role is selected, only the RM checkbox is disabled.
 */
export function StepRoleScopeEditor({
  group,
  onChange,
  lockedToReportingManager = false,
  reportingManagerDisabled = false,
}: {
  group: WorkflowRuleGroup;
  onChange: (group: WorkflowRuleGroup) => void;
  /** Role dropdown is reporting_manager — RM checked, both scopes disabled. */
  lockedToReportingManager?: boolean;
  /** Another role is selected — RM checkbox disabled and off. */
  reportingManagerDisabled?: boolean;
}) {
  const { t } = useTranslation();
  const rules = group.rules;
  const deptRule = findRule(rules, (r) => isDepartmentAttr(r.attribute));
  const rmRule = findRule(rules, (r) => isReportingManagerAttr(r.attribute));
  const rmLockedOff = reportingManagerDisabled && !lockedToReportingManager;
  const deptOn = lockedToReportingManager ? false : !!deptRule;
  const rmOn = lockedToReportingManager ? true : rmLockedOff ? false : !!rmRule;
  const rmDisabled = lockedToReportingManager || rmLockedOff;

  function setRules(next: WorkflowRuleGroup['rules']) {
    onChange({ ...group, match: group.match ?? 'all', rules: next });
  }

  function keepFormRules() {
    return rules.filter((r) => isFormAttr(r.attribute));
  }

  function keepOtherSystem(exclude: (r: (typeof rules)[number]) => boolean) {
    return rules.filter((r) => !isFormAttr(r.attribute) && !exclude(r));
  }

  function toggleDepartment(checked: boolean) {
    if (lockedToReportingManager) return;
    const form = keepFormRules();
    if (!checked) {
      const other = keepOtherSystem((r) => isDepartmentAttr(r.attribute));
      setRules([...other, ...form]);
      return;
    }
    // Product: dept scope and RM scope are mutually exclusive.
    const other = rules.filter(
      (r) =>
        !isFormAttr(r.attribute) &&
        !isDepartmentAttr(r.attribute) &&
        !isReportingManagerAttr(r.attribute),
    );
    setRules([
      ...other,
      {
        id: deptRule?.id ?? newRuleId(),
        attribute: ATTR_DEPARTMENT,
        operator: 'exists',
        value: true,
      },
      ...form,
    ]);
  }

  function toggleReportingManager(checked: boolean) {
    if (rmDisabled) return;
    const form = keepFormRules();
    if (!checked) {
      const other = keepOtherSystem((r) => isReportingManagerAttr(r.attribute));
      setRules([...other, ...form]);
      return;
    }
    const other = rules.filter(
      (r) =>
        !isFormAttr(r.attribute) &&
        !isDepartmentAttr(r.attribute) &&
        !isReportingManagerAttr(r.attribute),
    );
    setRules([
      ...other,
      {
        id: rmRule?.id ?? newRuleId(),
        attribute: ATTR_REPORTING_MANAGER,
        operator: 'equals',
        value: String(rmRule?.value ?? '1'),
      },
      ...form,
    ]);
  }

  return (
    <div className="space-y-1.5">
      <WorkflowFieldLabel hint={t('workflow:roleScopeHint')}>
        {t('workflow:roleScope')}
      </WorkflowFieldLabel>
      <div className="grid gap-2 sm:grid-cols-2">
        <label
          className={cn(
            'flex items-center gap-2 rounded-md border border-s-[3px] px-2.5 py-2 transition-colors',
            lockedToReportingManager
              ? 'cursor-not-allowed opacity-60'
              : 'cursor-pointer',
            deptOn
              ? 'border-blue-300/80 border-s-blue-600 bg-blue-50/80 text-slate-900 dark:border-blue-700/60 dark:bg-blue-950/30 dark:text-slate-100'
              : 'border-brand-border border-s-brand-border bg-clm-surface hover:bg-brand-hover',
          )}
        >
          <Checkbox
            checked={deptOn}
            disabled={lockedToReportingManager}
            onCheckedChange={toggleDepartment}
            className="accent-blue-600"
          />
          <span className="min-w-0 flex-1 text-xs font-medium">
            {t('workflow:condTypeDepartment')}
          </span>
          <HelpTip text={t('workflow:addDepartmentCondition')} />
        </label>

        <label
          className={cn(
            'flex items-center gap-2 rounded-md border border-s-[3px] px-2.5 py-2 transition-colors',
            rmDisabled
              ? 'cursor-not-allowed opacity-60'
              : 'cursor-pointer',
            rmOn
              ? 'border-blue-300/80 border-s-blue-600 bg-blue-50/80 text-slate-900 dark:border-blue-700/60 dark:bg-blue-950/30 dark:text-slate-100'
              : 'border-brand-border border-s-brand-border bg-clm-surface hover:bg-brand-hover',
          )}
        >
          <Checkbox
            checked={rmOn}
            disabled={rmDisabled}
            onCheckedChange={toggleReportingManager}
            className="accent-blue-600"
          />
          <span className="min-w-0 flex-1 text-xs font-medium">
            {t('workflow:condTypeReportingManager')}
          </span>
          <HelpTip text={t('workflow:addReportingManagerCondition')} />
        </label>
      </div>
    </div>
  );
}

export function emptyRoleScopeGroup(): WorkflowRuleGroup {
  return createRuleGroup();
}
