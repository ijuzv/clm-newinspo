/**
 * ponytail: import date + skip-key rules. Fails if start/end ordering or MSA rules regress.
 * Run: npx tsx apps/client-api/src/app/form-submissions/form-submissions-import.rules.check.ts
 */
import assert from 'node:assert/strict';
import {
  IMPORT_SKIP_FIELD_KEYS,
  isImportableField,
  isStartOnOrBeforeEnd,
  STALE_IMPORT_TEMPLATE_MESSAGE,
  isValidMsaProvide,
  msaDocumentsNeededFromProvide,
  hasMsaUploadPath,
  normalizeMsaProvide,
  isValidImportTargetStatus,
  resolveImportTargetStatus,
} from './form-submissions-import.rules.js';

assert.equal(isStartOnOrBeforeEnd('2026-01-01', '2026-08-17'), true);
assert.equal(isStartOnOrBeforeEnd('2026-08-17', '2026-08-17'), true);
assert.equal(isStartOnOrBeforeEnd('2026-08-18', '2026-08-17'), false);
assert.equal(isStartOnOrBeforeEnd(undefined, '2026-08-17'), true);

assert.equal(IMPORT_SKIP_FIELD_KEYS.has('msa_provide'), false);
assert.equal(IMPORT_SKIP_FIELD_KEYS.has('msa_document'), true);
assert.equal(
  isImportableField({ type: 'radio', fieldKey: 'msa_provide' }),
  true,
);
assert.equal(
  isImportableField({ type: 'file', fieldKey: 'msa_document' }),
  false,
);
assert.equal(
  isImportableField({ type: 'text', fieldKey: 'requestor_name' }),
  false,
);
assert.equal(isValidMsaProvide(''), true);
assert.equal(isValidMsaProvide('yes'), true);
assert.equal(isValidMsaProvide('no'), true);
assert.equal(isValidMsaProvide('maybe'), false);
assert.equal(normalizeMsaProvide('YES'), 'yes');
assert.equal(msaDocumentsNeededFromProvide('yes'), 'no');
assert.equal(msaDocumentsNeededFromProvide('no'), 'yes');
assert.equal(msaDocumentsNeededFromProvide(''), undefined);
assert.equal(hasMsaUploadPath([{ path: 'Submissions/a.pdf' }]), true);
assert.equal(hasMsaUploadPath([{ path: '  ' }]), false);
assert.equal(isValidImportTargetStatus(''), true);
assert.equal(isValidImportTargetStatus('Completed'), true);
assert.equal(isValidImportTargetStatus('executed'), true);
assert.equal(isValidImportTargetStatus('draft'), false);
assert.equal(resolveImportTargetStatus(''), 'completed');
assert.equal(resolveImportTargetStatus('EXECUTED'), 'executed');
assert.equal(STALE_IMPORT_TEMPLATE_MESSAGE.includes('latest template'), true);

console.log('form-submissions-import.rules.check.ts: ok');
