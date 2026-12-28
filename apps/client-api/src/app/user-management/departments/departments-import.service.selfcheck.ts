/**
 * Runnable check for department import validation helpers.
 * Run: npx tsx apps/client-api/src/app/user-management/departments/departments-import.service.selfcheck.ts
 */
import assert from 'node:assert/strict';
import { toLowerSnake } from '../common/codes.js';

function collectFileCodeErrors(
  names: string[],
): { code: string; errors: string[] }[] {
  const codesInFile = new Map<string, number>();
  return names.map((name, index) => {
    const row = index + 2;
    const code = name.trim() ? toLowerSnake(name) : '';
    const errors: string[] = [];
    if (!name.trim()) errors.push('Name is required.');
    if (code) {
      const first = codesInFile.get(code);
      if (first !== undefined) {
        errors.push(`Duplicate code "${code}" (same as row ${first}).`);
      } else {
        codesInFile.set(code, row);
      }
    }
    return { code, errors };
  });
}

const dupes = collectFileCodeErrors(['Legal Ops', 'Legal_Ops', 'Finance']);
assert.equal(dupes[0].code, 'legal_ops');
assert.equal(dupes[1].code, 'legal_ops');
assert.ok(dupes[1].errors.some((e) => e.includes('Duplicate code')));
assert.equal(dupes[2].errors.length, 0);

const empty = collectFileCodeErrors(['  ']);
assert.ok(empty[0].errors.includes('Name is required.'));

console.log('departments-import.service.selfcheck: ok');
