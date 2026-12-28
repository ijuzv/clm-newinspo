/**
 * Runnable check for user-import duplicate-department rule.
 * Run: node --import tsx apps/client-api/src/app/user-management/users/users-import.service.selfcheck.ts
 */
import assert from 'node:assert/strict';

function findDuplicateDepartments(
  rows: { email: string; departmentCode: string; row: number }[],
): string[] {
  const errors: string[] = [];
  const byEmail = new Map<string, { departmentCode: string; row: number }[]>();
  for (const r of rows) {
    const list = byEmail.get(r.email) ?? [];
    list.push(r);
    byEmail.set(r.email, list);
  }
  for (const [, list] of byEmail) {
    const seen = new Map<string, number>();
    for (const r of list) {
      const prev = seen.get(r.departmentCode);
      if (prev !== undefined) {
        errors.push(
          `Department "${r.departmentCode}" is already selected for this user. Please select another department.`,
        );
      } else {
        seen.set(r.departmentCode, r.row);
      }
    }
  }
  return errors;
}

const errs = findDuplicateDepartments([
  { email: 'a@x.com', departmentCode: 'engineering', row: 2 },
  { email: 'a@x.com', departmentCode: 'engineering', row: 3 },
  { email: 'a@x.com', departmentCode: 'finance', row: 4 },
]);
assert.equal(errs.length, 1);
assert.match(errs[0], /already selected/);

console.log('users-import.service.selfcheck: ok');
