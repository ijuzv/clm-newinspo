/**
 * Runnable check for department import file parsing.
 * Run: node --import tsx apps/client-web/src/features/user-management/lib/department-import.selfcheck.ts
 */
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseDepartmentImportFile } from './department-import.js';

function sheetToFile(rows: unknown[][]): File {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Departments');
  const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return new File([new Uint8Array(buffer)], 'test.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function main() {
  const file = sheetToFile([
    ['Name', 'Description'],
    ['Engineering', 'Builds products'],
    ['  ', ''],
    ['Finance', ''],
  ]);

  const parsed = await parseDepartmentImportFile(file);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'Engineering');
  assert.equal(parsed[0].description, 'Builds products');
  assert.equal(parsed[1].name, 'Finance');
  console.log('department-import.selfcheck: ok');
}

void main();
