import {
  formatCronSchedule,
  nextSequenceNumber,
  normalizeSequenceSteps,
  previewModuleCode,
  sanitizeOrgPrefix,
  sequencePadFitsNext,
  type ModulePrefixConfig,
} from './types.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const sample: ModulePrefixConfig = {
  id: '1',
  moduleId: 'formsubmissions',
  systemPrefix: 'FSB',
  orgPrefix: 'ACNE',
  numberMode: 'sequence',
  timestampFormat: 'YYYYMMDDHHmmss',
  sequenceSteps: '0000',
  sequenceStart: 1,
  currentId: null,
  skipWorkflowApprovals: false,
};

assert(sanitizeOrgPrefix('ac-ne1') === 'ACNE', 'org prefix sanitize');
assert(normalizeSequenceSteps('0000') === '0000', 'sequence steps normalize');
assert(normalizeSequenceSteps('0001') === '000', 'non-zeros stripped from steps');
assert(nextSequenceNumber(null) === 1, 'first sequence');
assert(nextSequenceNumber(89) === 90, 'number cursor next');
assert(
  previewModuleCode(sample) === 'FSB-ACNE-0001',
  'sequence preview first',
);
assert(
  previewModuleCode({ ...sample, currentId: '0089' }) === 'FSB-ACNE-0090',
  'sequence preview next',
);
assert(
  previewModuleCode({ ...sample, currentId: '89' }) === 'FSB-ACNE-0090',
  'sequence preview numeric string',
);
assert(
  previewModuleCode({
    ...sample,
    currentId: '0089',
    sequenceSteps: '00000',
  }) === 'FSB-ACNE-00090',
  'sequence preview widen',
);
assert(
  sequencePadFitsNext({ ...sample, currentId: '5678', sequenceSteps: '000' }) ===
    false,
  'pad shrink reject',
);
assert(
  formatCronSchedule('mins', 5) === 'Every 5 minutes',
  'cron schedule mins',
);
assert(formatCronSchedule('daily', 1) === 'Daily', 'cron schedule daily');

console.log('configurations types self-check: ok');
