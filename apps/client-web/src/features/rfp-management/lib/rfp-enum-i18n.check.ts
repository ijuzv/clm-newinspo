import assert from 'node:assert/strict';
import { enumSlug } from './rfp-enum-i18n.js';

assert.equal(enumSlug('Critical'), 'critical');
assert.equal(enumSlug('Staffing & Recruitment'), 'staffing_recruitment');
assert.equal(enumSlug('Professional Service'), 'professional_service');
assert.equal(enumSlug('Under_evaluation'), 'under_evaluation');
assert.equal(enumSlug('IT & Software'), 'it_software');
assert.equal(enumSlug('Risk, Legal and Integrity'), 'risk_legal_and_integrity');

console.log('rfp-enum-i18n.check: ok');
