import type { WorkflowRule, WorkflowRuleGroup } from '@clm/workflow';
import { createRuleGroup } from '@clm/workflow';
import { useTranslation } from '@clm/language';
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
import type { FormField } from '../../features/form-builder/lib/form-types.js';
import { SelectOptionText, wf } from './workflow-ui.js';
import { isFormAttr, newRuleId } from './condition-attrs.js';
import {
  coerceRuleValue,
  conditionValueKind,
  defaultOperatorForField,
  operatorNeedsValue,
  operatorsForField,
  selectOptionsForField,
  valueInputType,
} from './lib/condition-field-types.js';
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { cn } from '../../features/form-builder/lib/utils.js';

function businessLogicFormFields(formFields: FormField[]) {
  return formFields.filter((f) => f.businessLogic && f.fieldKey);
}

function fieldForAttribute(
  fields: FormField[],
  attribute: string,
): FormField | undefined {
  const key = attribute.replace(/^form\./, '');
  return fields.find((f) => f.fieldKey === key);
}

export function emptyConditions(): WorkflowRuleGroup {
  return createRuleGroup();
}

/**
 * Form-field conditions only (department / RM live under Role).
 * Operators and value controls follow the selected field type:
 * text → string ops, number/currency → numeric ops,
 * date/datetime → before/after, select/radio → equals + options.
 */
export function StepConditionsEditor({
  group,
  onChange,
  formFields,
  disabled = false,
}: {
  group: WorkflowRuleGroup;
  onChange: (group: WorkflowRuleGroup) => void;
  formFields: FormField[];
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const logicalFields = businessLogicFormFields(formFields);

  const systemRules = group.rules.filter((r) => !isFormAttr(r.attribute));
  const formEntries = group.rules
    .map((rule, index) => ({ rule, index }))
    .filter(({ rule }) => isFormAttr(rule.attribute));

  function commit(formRules: WorkflowRule[], match = group.match) {
    onChange({ ...group, match, rules: [...systemRules, ...formRules] });
  }

  function formRulesOnly(): WorkflowRule[] {
    return group.rules.filter((r) => isFormAttr(r.attribute));
  }

  function updateFormRule(index: number, patch: Partial<WorkflowRule>) {
    const next = [...group.rules];
    next[index] = { ...next[index]!, ...patch };
    onChange({
      ...group,
      rules: next,
    });
  }

  function removeFormRule(index: number) {
    onChange({
      ...group,
      rules: group.rules.filter((_, i) => i !== index),
    });
  }

  function addFormLogic() {
    const first = logicalFields[0];
    if (!first?.fieldKey) return;
    commit([
      ...formRulesOnly(),
      {
        id: newRuleId(),
        attribute: `form.${first.fieldKey}`,
        operator: defaultOperatorForField(first),
        value: '',
      },
    ]);
  }

  function changeField(index: number, attribute: string) {
    const field = fieldForAttribute(logicalFields, attribute);
    const operator = defaultOperatorForField(field);
    updateFormRule(index, {
      attribute,
      operator,
      value: operatorNeedsValue(operator) ? '' : undefined,
    });
  }

  function changeOperator(index: number, operator: WorkflowRule['operator']) {
    updateFormRule(index, {
      operator,
      value: operatorNeedsValue(operator)
        ? (group.rules[index]?.value ?? '')
        : undefined,
    });
  }

  const hasFormRules = formEntries.length > 0;
  const noFields = logicalFields.length === 0;
  const match = (group.match ?? 'all') as 'all' | 'any';

  return (
    <div className="space-y-3">
      <div className="p-3">
        {noFields ? (
          <div className="rounded-md border border-dashed border-amber-300/70 bg-amber-50/60 px-3 py-3 dark:border-amber-800/50 dark:bg-amber-950/20">
            <p className="text-xs font-medium text-amber-950 dark:text-amber-100">
              {t('workflow:linkFormForRules')}
            </p>
            <p className={cn('mt-0.5', wf.caption)}>
              {t('workflow:conditionsFormOnlyHint')}
            </p>
          </div>
        ) : hasFormRules ? (
          <div>
            <div className="mb-1 hidden grid-cols-[6.5rem_1.2fr_0.95fr_1fr_2rem] gap-2 px-2 text-[10px] font-semibold uppercase tracking-wide text-brand-muted sm:grid">
              <span>{t('workflow:match')}</span>
              <span>{t('workflow:ruleField')}</span>
              <span>{t('workflow:ruleOperator')}</span>
              <span>{t('workflow:ruleValue')}</span>
              <span />
            </div>
            <ul className="space-y-2">
              {formEntries.map(({ rule, index }, ordinal) => {
                const field = fieldForAttribute(logicalFields, rule.attribute);
                const fieldKey = rule.attribute.replace(/^form\./, '');
                const fieldLabel = field?.label || fieldKey;
                const operators = operatorsForField(field);
                const needsValue = operatorNeedsValue(rule.operator);
                const options = selectOptionsForField(field);
                const valueKind = conditionValueKind(field);
                const inputType = valueInputType(field);
                const opLabel =
                  operators.find((o) => o.value === rule.operator)?.labelKey ??
                  operators[0]?.labelKey ??
                  'opEquals';
                const safeOperator = operators.some(
                  (o) => o.value === rule.operator,
                )
                  ? rule.operator
                  : (operators[0]?.value ?? 'equals');
                const selectedOptionLabel =
                  options.find((o) => o.value === String(rule.value ?? ''))
                    ?.label ||
                  String(rule.value ?? '') ||
                  t('workflow:ruleValuePlaceholder');

                return (
                  <li
                    key={rule.id}
                    className="grid gap-2 rounded-lg border border-slate-300/80 bg-clm-surface p-2 shadow-sm dark:border-slate-700 sm:grid-cols-[6.5rem_1.2fr_0.95fr_1fr_2rem]"
                  >
                    <div className="flex items-center">
                      {ordinal === 0 ? (
                        <span className="px-1 text-[10px] font-semibold uppercase tracking-wide text-brand-ink/45">
                          {t('workflow:matchFirstRule')}
                        </span>
                      ) : (
                        <span className="px-1 text-[10px] font-semibold uppercase tracking-wide text-brand-ink/45">
                          {match === 'all'
                            ? t('workflow:matchAndShort')
                            : t('workflow:matchOrShort')}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <Select
                        value={rule.attribute}
                        onValueChange={(attribute) =>
                          changeField(index, attribute)
                        }
                      >
                        <SelectTrigger
                          className={wf.control}
                          aria-label={t('workflow:ruleField')}
                        >
                          <SelectValue displayValue={fieldLabel} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectLabel>
                            {t('workflow:formLogicalFields')}
                          </SelectLabel>
                          {logicalFields.map((f) => (
                            <SelectItem key={f.id} value={`form.${f.fieldKey}`}>
                              <SelectOptionText
                                title={f.label || f.fieldKey!}
                                description={`${f.fieldKey} · ${f.type}`}
                              />
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Select
                        value={safeOperator}
                        onValueChange={(op) =>
                          changeOperator(index, op as WorkflowRule['operator'])
                        }
                      >
                        <SelectTrigger
                          className={wf.control}
                          aria-label={t('workflow:ruleOperator')}
                        >
                          <SelectValue
                            displayValue={t(`workflow:${opLabel}`)}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {operators.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {t(`workflow:${o.labelKey}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {needsValue ? (
                      <div>
                        {valueKind === 'select' && options.length > 0 ? (
                          <Select
                            value={String(rule.value ?? '')}
                            onValueChange={(value) =>
                              updateFormRule(index, { value })
                            }
                          >
                            <SelectTrigger
                              className={cn(wf.control, wf.input)}
                              aria-label={t('workflow:ruleValue')}
                            >
                              <SelectValue displayValue={selectedOptionLabel} />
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
                            type={inputType}
                            className={cn(wf.control, wf.input)}
                            aria-label={t('workflow:ruleValue')}
                            placeholder={t('workflow:ruleValuePlaceholder')}
                            value={String(rule.value ?? '')}
                            onChange={(e) =>
                              updateFormRule(index, {
                                value: coerceRuleValue(field, e.target.value),
                              })
                            }
                          />
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center">
                        <span className={wf.caption}>
                          {t('workflow:ruleValueNotNeeded')}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-danger"
                        aria-label={t('workflow:removeRule')}
                        disabled={disabled}
                        onClick={() => removeFormRule(index)}
                      >
                        <TrashIcon className={wf.icon} />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className={cn('py-3 text-center', wf.caption)}>
            {t('workflow:noFormRulesDescription')}
          </p>
        )}

        <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5"
            disabled={noFields || disabled}
            onClick={addFormLogic}
            title={
              noFields
                ? t('workflow:linkFormForRules')
                : t('workflow:addFormLogicCondition')
            }
          >
            <PlusIcon className="h-3.5 w-3.5" />
            {t('workflow:addRule')}
          </Button>
        </div>
      </div>
    </div>
  );
}
