import type {
  RuleOperator,
  WorkflowContext,
  WorkflowRule,
  WorkflowRuleGroup,
} from './types.js';

function scalarValue(value: unknown): unknown {
  if (typeof value === 'object' && value !== null) {
    if ('amount' in value) return (value as { amount: unknown }).amount;
    // daterange fields store { from, to } — compare against the range start.
    if ('from' in value) return (value as { from: unknown }).from;
  }
  return value;
}

function normalize(value: unknown): string {
  const scalar = scalarValue(value);
  if (scalar === undefined || scalar === null) return '';
  if (typeof scalar === 'boolean') return scalar ? 'true' : 'false';
  if (typeof scalar === 'number') return String(scalar);
  if (typeof scalar === 'string') return scalar;
  if (Array.isArray(scalar)) return scalar.map((v) => normalize(v)).join(',');
  return String(scalar);
}

function toNumber(value: unknown): number {
  const raw = String(scalarValue(value) ?? '');
  const stripped = raw.replace(/[^0-9.-]/g, '');
  const n = Number(stripped);
  if (stripped !== '' && Number.isFinite(n)) return n;
  // Dates (e.g. "2024-01-01") aren't valid Number() literals — compare as timestamps instead.
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function toTime(value: unknown): number | null {
  const scalar = scalarValue(value);
  if (scalar === undefined || scalar === null || scalar === '') return null;
  if (typeof scalar === 'number' && Number.isFinite(scalar)) return scalar;
  const parsed = Date.parse(String(scalar));
  return Number.isFinite(parsed) ? parsed : null;
}

function compareList(actual: unknown, expected: unknown[]): boolean {
  const haystack = Array.isArray(actual)
    ? actual.map((v) => normalize(v))
    : [normalize(actual)];
  const needles = expected.map((v) => normalize(v));
  return needles.some((needle) => haystack.includes(needle));
}

export function evaluateRule(
  rule: WorkflowRule,
  context: WorkflowContext,
): boolean {
  const actual = context[rule.attribute];

  switch (rule.operator as RuleOperator) {
    case 'equals':
      return (
        normalize(actual).toLowerCase() === normalize(rule.value).toLowerCase()
      );
    case 'not_equals':
      return (
        normalize(actual).toLowerCase() !== normalize(rule.value).toLowerCase()
      );
    case 'greater_than':
      return toNumber(actual) > toNumber(rule.value);
    case 'greater_than_or_equal':
      return toNumber(actual) >= toNumber(rule.value);
    case 'less_than':
      return toNumber(actual) < toNumber(rule.value);
    case 'less_than_or_equal':
      return toNumber(actual) <= toNumber(rule.value);
    case 'in':
      return compareList(
        actual,
        rule.values ?? (rule.value == null ? [] : [rule.value]),
      );
    case 'not_in':
      return !compareList(
        actual,
        rule.values ?? (rule.value == null ? [] : [rule.value]),
      );
    case 'contains':
      return normalize(actual).includes(normalize(rule.value));
    case 'not_contains':
      return !normalize(actual).includes(normalize(rule.value));
    case 'starts_with':
      return normalize(actual).startsWith(normalize(rule.value));
    case 'ends_with':
      return normalize(actual).endsWith(normalize(rule.value));
    case 'true':
      return actual === true || normalize(actual) === 'true';
    case 'false':
      return actual === false || normalize(actual) === 'false';
    case 'exists':
      return (
        actual !== undefined &&
        actual !== null &&
        normalize(actual).trim() !== ''
      );
    case 'missing':
      return (
        actual === undefined ||
        actual === null ||
        normalize(actual).trim() === ''
      );
    case 'before': {
      const left = toTime(actual);
      const right = toTime(rule.value);
      return left != null && right != null && left < right;
    }
    case 'after': {
      const left = toTime(actual);
      const right = toTime(rule.value);
      return left != null && right != null && left > right;
    }
    default:
      return false;
  }
}

export function evaluateRuleGroup(
  group: WorkflowRuleGroup,
  context: WorkflowContext,
): boolean {
  const ruleResults = group.rules
    .filter((r) => r.attribute?.trim())
    .map((r) => evaluateRule(r, context));
  const nested = (group.groups ?? []).map((g) => evaluateRuleGroup(g, context));
  const results = [...ruleResults, ...nested];
  if (!results.length) return true;
  return group.match === 'any' ? results.some(Boolean) : results.every(Boolean);
}

/** ponytail: runnable self-check for date/daterange comparisons in evaluateRule */
if (
  typeof process !== 'undefined' &&
  process &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))
) {
  const assert = (cond: boolean, msg: string) => {
    if (!cond) throw new Error(msg);
  };
  const rule = (operator: RuleOperator, value: unknown): WorkflowRule => ({
    id: 'r',
    attribute: 'form.contract_tenure',
    operator,
    value,
  });

  assert(
    evaluateRule(rule('greater_than', '2024-01-01'), {
      'form.contract_tenure': '2024-06-15',
    }),
    'date greater_than should compare chronologically',
  );
  assert(
    !evaluateRule(rule('less_than', '2024-01-01'), {
      'form.contract_tenure': '2024-06-15',
    }),
    'date less_than should compare chronologically',
  );
  assert(
    evaluateRule(rule('equals', '2024-01-01'), {
      'form.contract_tenure': { from: '2024-01-01', to: '2024-12-31' },
    }),
    'daterange equals should compare against range start (from)',
  );
  assert(
    evaluateRule(rule('greater_than', '2023-12-01'), {
      'form.contract_tenure': { from: '2024-01-01', to: '2024-12-31' },
    }),
    'daterange greater_than should compare against range start (from)',
  );
  console.log('workflow engine-core rules self-check ok');
}
