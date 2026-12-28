import { format, isValid, parseISO } from 'date-fns';
import { useTranslation } from '@clm/language';
import { TimestampField } from '../../../components/TimestampField.js';
import { Button } from '../ui/button.js';
import { Calendar } from '../ui/calendar.js';
import { Input } from '../ui/input.js';
import { Label } from '../ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select.js';
import { getOptionItems } from '../lib/form-field-utils.js';
import { fieldDateInputClass } from '../../../lib/field-styles.js';
import {
  emptyFieldCondition,
  getConditionSourceFields,
  operatorsForSourceField,
  type DateRangePart,
  type FieldCondition,
  type FormField,
  type RuleOperator,
  type SetValueRule,
} from '../lib/form-types.js';
import { fieldTypeLabel, ruleOperatorLabel } from '../lib/form-i18n.js';
import { Plus, Trash2 } from './icons.js';

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function needsCompareValue(operator: RuleOperator | undefined): boolean {
  return !!operator && operator !== 'empty' && operator !== 'notEmpty';
}

interface ConditionRowProps {
  condition: FieldCondition;
  sourceFields: FormField[];
  onChange: (next: FieldCondition) => void;
  onRemove: () => void;
}

function ConditionRow({
  condition,
  sourceFields,
  onChange,
  onRemove,
}: ConditionRowProps) {
  const { t } = useTranslation();
  const source = sourceFields.find((f) => f.id === condition.fieldId);
  const operators = operatorsForSourceField(source);
  const optionItems = source ? getOptionItems(source) : [];
  const isOnOff =
    source?.type === 'checkbox' ||
    source?.type === 'terms' ||
    source?.type === 'toggle';
  const isDateRange = source?.type === 'daterange';
  const isDateValue = source?.type === 'date' || isDateRange;
  const isDateTimeValue =
    source?.type === 'datetime' || source?.type === 'timestamp';
  const showValueInput =
    needsCompareValue(condition.operator) &&
    !isOnOff &&
    !!source &&
    (!isDateRange || !!condition.rangePart);
  const dateValue = (() => {
    const raw = condition.value?.trim();
    if (!raw) return undefined;
    const parsed = parseISO(raw);
    return isValid(parsed) ? parsed : undefined;
  })();

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-2.5">
      <div className="flex flex-col gap-2">
        <Select
          value={condition.fieldId || undefined}
          onValueChange={(fieldId) => {
            const nextSource = sourceFields.find((f) => f.id === fieldId);
            const ops = operatorsForSourceField(nextSource);
            const operator =
              condition.operator && ops.includes(condition.operator)
                ? condition.operator
                : undefined;
            onChange({
              fieldId,
              operator,
              value: '',
              // ponytail: rangePart only for daterange — clear for every other type
              rangePart: undefined,
            });
          }}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder={t('formBuilder:placeholders.whenField')} />
          </SelectTrigger>
          <SelectContent>
            {sourceFields.map((f) => (
              <SelectItem key={f.id} value={f.id} className="text-xs">
                {f.label || fieldTypeLabel(t, f.type)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {isDateRange && (
          <Select
            value={condition.rangePart}
            onValueChange={(rangePart) =>
              onChange({
                ...condition,
                rangePart: rangePart as DateRangePart,
                value: '',
              })
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue
                placeholder={t('formBuilder:placeholders.whichDate')}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="from" className="text-xs">
                {source.startLabel || t('formBuilder:labels.startDate')}
              </SelectItem>
              <SelectItem value="to" className="text-xs">
                {source.endLabel || t('formBuilder:labels.endDate')}
              </SelectItem>
            </SelectContent>
          </Select>
        )}

        <Select
          value={condition.operator}
          onValueChange={(operator) =>
            onChange({
              ...condition,
              operator: operator as RuleOperator,
              value: needsCompareValue(operator as RuleOperator)
                ? condition.value
                : '',
            })
          }
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue
              placeholder={t('formBuilder:placeholders.operator')}
            />
          </SelectTrigger>
          <SelectContent>
            {operators.map((op) => (
              <SelectItem key={op} value={op} className="text-xs">
                {ruleOperatorLabel(t, op)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {needsCompareValue(condition.operator) && isOnOff && (
          <Select
            value={condition.value || undefined}
            onValueChange={(value) => onChange({ ...condition, value })}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder={t('formBuilder:placeholders.value')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="true" className="text-xs">
                {t('formBuilder:labels.checked')}
              </SelectItem>
              <SelectItem value="false" className="text-xs">
                {t('formBuilder:labels.unchecked')}
              </SelectItem>
            </SelectContent>
          </Select>
        )}

        {showValueInput && optionItems.length > 0 ? (
          <Select
            value={condition.value || undefined}
            onValueChange={(value) => onChange({ ...condition, value })}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder={t('formBuilder:placeholders.value')} />
            </SelectTrigger>
            <SelectContent>
              {optionItems.map((o) => (
                <SelectItem key={o.value} value={o.value} className="text-xs">
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : showValueInput && isDateValue ? (
          <Calendar
            mode="single"
            selected={dateValue}
            onSelect={(d) =>
              onChange({
                ...condition,
                value: d ? format(d, 'yyyy-MM-dd') : '',
              })
            }
            className={`h-8 ${fieldDateInputClass} px-2 text-xs`}
            onClick={(e) => {
              const el = e.currentTarget;
              if (typeof el.showPicker === 'function') {
                try {
                  el.showPicker();
                } catch {
                  /* unsupported — native control still works */
                }
              }
            }}
          />
        ) : showValueInput && isDateTimeValue ? (
          <TimestampField
            value={condition.value || undefined}
            onChange={(iso) => onChange({ ...condition, value: iso })}
            formatPattern={source.timestampFormat}
            className="gap-1.5 sm:grid-cols-2 [&_input]:h-8 [&_input]:text-xs"
          />
        ) : showValueInput ? (
          <Input
            className="h-8 text-xs"
            placeholder={t('formBuilder:labels.value')}
            value={condition.value ?? ''}
            onChange={(e) => onChange({ ...condition, value: e.target.value })}
          />
        ) : null}
      </div>

      <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
        <Trash2 className="mr-1 h-3 w-3" />
        Remove
      </Button>
    </div>
  );
}

interface FieldRulesEditorProps {
  field: FormField;
  allFields: FormField[];
  onUpdate: (patch: Partial<FormField>) => void;
}

export function FieldRulesEditor({
  field,
  allFields,
  onUpdate,
}: FieldRulesEditorProps) {
  const { t } = useTranslation();
  const sourceFields = getConditionSourceFields(allFields, field.id);
  const showWhen = field.showWhen ?? [];
  const setValueWhen = field.setValueWhen ?? [];

  function updateShowWhen(next: FieldCondition[]) {
    onUpdate({ showWhen: next.length ? next : undefined });
  }

  function updateSetValueWhen(next: SetValueRule[]) {
    onUpdate({ setValueWhen: next.length ? next : undefined });
  }

  if (sourceFields.length === 0) {
    return (
      <p className="text-[11px] text-muted-foreground">
        {t('formBuilder:labels.rulesNeedFields')}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs">
            {t('formBuilder:labels.showThisFieldWhen')}
          </Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={() =>
              updateShowWhen([...showWhen, emptyFieldCondition()])
            }
          >
            <Plus className="mr-1 h-3 w-3" />
            {t('formBuilder:labels.addCondition')}
          </Button>
        </div>
        {showWhen.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            {t('formBuilder:labels.alwaysVisible')}
          </p>
        ) : (
          <>
            <p className="text-[10px] text-muted-foreground">
              {t('formBuilder:labels.andHint')}
            </p>
            <div className="space-y-2">
              {showWhen.map((c, i) => (
                <ConditionRow
                  key={`show-${i}`}
                  condition={c}
                  sourceFields={sourceFields}
                  onChange={(next) => {
                    const copy = [...showWhen];
                    copy[i] = next;
                    updateShowWhen(copy);
                  }}
                  onRemove={() =>
                    updateShowWhen(showWhen.filter((_, j) => j !== i))
                  }
                />
              ))}
            </div>
          </>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs">
            {t('formBuilder:labels.setValueWhen')}
          </Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={() =>
              updateSetValueWhen([
                ...setValueWhen,
                {
                  id: uid(),
                  when: [emptyFieldCondition()],
                  value: '',
                },
              ])
            }
          >
            <Plus className="mr-1 h-3 w-3" />
            {t('formBuilder:labels.addRule')}
          </Button>
        </div>
        {setValueWhen.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            {t('formBuilder:labels.setValueHint')}
          </p>
        ) : (
          <div className="space-y-3">
            {setValueWhen.map((rule, ruleIndex) => (
              <div
                key={rule.id}
                className="space-y-2 rounded-lg border border-border p-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    {t('formBuilder:labels.ruleN', { n: ruleIndex + 1 })}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-destructive"
                    onClick={() =>
                      updateSetValueWhen(
                        setValueWhen.filter((r) => r.id !== rule.id),
                      )
                    }
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
                {rule.when.map((c, condIndex) => (
                  <ConditionRow
                    key={`${rule.id}-${condIndex}`}
                    condition={c}
                    sourceFields={sourceFields}
                    onChange={(next) => {
                      const copy = setValueWhen.map((r) =>
                        r.id === rule.id
                          ? {
                            ...r,
                            when: r.when.map((w, j) =>
                              j === condIndex ? next : w,
                            ),
                          }
                          : r,
                      );
                      updateSetValueWhen(copy);
                    }}
                    onRemove={() => {
                      const nextWhen = rule.when.filter(
                        (_, j) => j !== condIndex,
                      );
                      if (!nextWhen.length) {
                        updateSetValueWhen(
                          setValueWhen.filter((r) => r.id !== rule.id),
                        );
                        return;
                      }
                      updateSetValueWhen(
                        setValueWhen.map((r) =>
                          r.id === rule.id ? { ...r, when: nextWhen } : r,
                        ),
                      );
                    }}
                  />
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 w-full text-[11px]"
                  onClick={() =>
                    updateSetValueWhen(
                      setValueWhen.map((r) =>
                        r.id === rule.id
                          ? {
                            ...r,
                            when: [...r.when, emptyFieldCondition()],
                          }
                          : r,
                      ),
                    )
                  }
                >
                  <Plus className="mr-1 h-3 w-3" />
                  And…
                </Button>
                <div className="space-y-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Then set to
                  </Label>
                  {(field.type === 'checkbox' ||
                    field.type === 'terms' ||
                    field.type === 'toggle') && (
                      <Select
                        value={rule.value || undefined}
                        onValueChange={(value) =>
                          updateSetValueWhen(
                            setValueWhen.map((r) =>
                              r.id === rule.id ? { ...r, value } : r,
                            ),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue
                            placeholder={t('formBuilder:placeholders.value')}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="true">
                            {t('formBuilder:labels.checked')}
                          </SelectItem>
                          <SelectItem value="false">
                            {t('formBuilder:labels.unchecked')}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  {(field.type === 'select' || field.type === 'radio') &&
                    getOptionItems(field).length > 0 ? (
                    <Select
                      value={rule.value || undefined}
                      onValueChange={(value) =>
                        updateSetValueWhen(
                          setValueWhen.map((r) =>
                            r.id === rule.id ? { ...r, value } : r,
                          ),
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue
                          placeholder={t(
                            'formBuilder:placeholders.selectValue',
                          )}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {getOptionItems(field).map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : field.type !== 'checkbox' &&
                    field.type !== 'terms' &&
                    field.type !== 'toggle' ? (
                    <Input
                      className="h-8 text-xs"
                      placeholder={t('formBuilder:placeholders.valueToSet')}
                      value={rule.value}
                      onChange={(e) =>
                        updateSetValueWhen(
                          setValueWhen.map((r) =>
                            r.id === rule.id
                              ? { ...r, value: e.target.value }
                              : r,
                          ),
                        )
                      }
                    />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
