/**
 * ponytail: hide already-selected departments on other assignment rows.
 * Run: npx tsx apps/client-web/src/features/user-management/components/users/assignment-departments.check.ts
 */
import {
  canAddAssignmentRow,
  departmentOptionsForRow,
} from './assignment-departments.js';

const depts = [
  { id: 'c', name: 'Commercial' },
  { id: 'l', name: 'Legal' },
  { id: 'f', name: 'Finance' },
];
const rows = [
  { departmentId: 'c' },
  { departmentId: '' },
];

const second = departmentOptionsForRow(depts, rows, 1).map((d) => d.id);
const first = departmentOptionsForRow(depts, rows, 0).map((d) => d.id);

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

assert(!second.includes('c'), 'second row hides Commercial');
assert(second.includes('l') && second.includes('f'), 'second row keeps others');
assert(first.includes('c'), 'current row still shows its department');
assert(canAddAssignmentRow(3, 2), 'can add while departments remain');
assert(!canAddAssignmentRow(3, 3), 'cannot add when all departments used');
assert(canAddAssignmentRow(0, 1), 'allow add while department list is empty');

console.log('assignment-departments.check.ts: ok');
