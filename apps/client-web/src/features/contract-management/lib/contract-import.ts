import ExcelJS from 'exceljs';
import type { FormField } from '../../form-builder/lib/form-types.js';
import { isDecorativeField } from '../../form-builder/lib/form-types.js';
import { getFieldPayloadKey, getOptionItems } from '../../form-builder/lib/form-field-utils.js';

export type CodeOption = { code: string; name: string };
export type UserOption = { id: string; name: string; employeeId?: string };

export type ImportLookups = {
  departments: CodeOption[];
  vendors: CodeOption[];
  users: UserOption[];
  roles: CodeOption[];
};

export type ImportColumn = {
  header: string;
  fieldKey: string;
  type: string;
  required: boolean;
  part: 'value' | 'from' | 'to' | 'amount' | 'requestor' | 'targetStatus';
  options: { label: string; value: string }[];
};

export type ContractImportValues = Record<string, string>;

export type ParsedContractImport = {
  formTemplateId: string;
  columns: ImportColumn[];
  rows: ContractImportValues[];
};

export type ImportContractApiItem = {
  payload: Record<string, unknown>;
  vendorCode: string;
  departmentCode?: string;
  requestorUserId?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  contractValue?: { amount?: string; currency?: string };
  msaDocumentsNeeded?: 'yes' | 'no';
  targetStatus?: string;
  msaDocument?: Array<{
    path?: string;
    name?: string;
    size?: number;
    type?: string;
  }>;
  attachments?: Array<{
    fileKey: string;
    kind?: string;
    fieldKey?: string;
    originalFileName?: string;
    contentType?: string;
    sizeBytes?: number;
  }>;
};

const SKIP_KEYS = new Set([
  'requestor_name',
  'requestor_email',
  'msa_document',
  'counterparty_signature_required',
  'signature_method',
  'primary_name',
  'primary_email',
  'secondary_name',
  'secondary_email',
]);

const SKIP_TYPES = new Set([
  'file',
  'signature',
  'evaluationCriteria',
  'pricingCriteria',
]);

const MAX_DATA_ROWS = 500;
const REQUESTOR_KEY = '__requestor';
const TARGET_STATUS_KEY = '__targetStatus';

const TARGET_STATUS_OPTIONS = [
  { label: 'Completed', value: 'completed' },
  { label: 'Executed', value: 'executed' },
];

function colKey(column: ImportColumn): string {
  if (column.part === 'requestor') return REQUESTOR_KEY;
  if (column.part === 'targetStatus') return TARGET_STATUS_KEY;
  if (column.part === 'value' || column.part === 'amount') return column.fieldKey;
  return `${column.fieldKey}::${column.part}`;
}

function userDisplay(user: UserOption): string {
  return user.employeeId
    ? `${user.name} (${user.employeeId})`
    : user.name;
}

export function isImportableTemplateField(field: FormField): boolean {
  const key = getFieldPayloadKey(field);
  if (isDecorativeField(field.type)) return false;
  if (SKIP_TYPES.has(field.type)) return false;
  if (SKIP_KEYS.has(key)) return false;
  return true;
}

function liveOptions(field: FormField, lookups: ImportLookups): {
  label: string;
  value: string;
}[] {
  if (field.type === 'department') {
    return lookups.departments.map((d) => ({ label: d.name, value: d.code }));
  }
  if (field.type === 'vendor') {
    return lookups.vendors.map((v) => ({ label: v.name, value: v.code }));
  }
  if (field.type === 'role' || field.type === 'roles') {
    return lookups.roles.map((r) => ({ label: r.name, value: r.code }));
  }
  if (
    field.type === 'user' ||
    field.type === 'users' ||
    field.type === 'manager' ||
    field.type === 'approver' ||
    field.type === 'reviewer'
  ) {
    return lookups.users.map((u) => ({
      label: userDisplay(u),
      value: u.id,
    }));
  }
  if (
    field.type === 'select' ||
    field.type === 'radio' ||
    field.type === 'multiselect' ||
    field.type === 'multicheckbox'
  ) {
    return getOptionItems(field);
  }
  return [];
}

export function buildImportColumns(
  fields: FormField[],
  lookups: ImportLookups,
): ImportColumn[] {
  const columns: ImportColumn[] = [
    {
      header: 'Requestor',
      fieldKey: REQUESTOR_KEY,
      type: 'user',
      required: false,
      part: 'requestor',
      options: lookups.users.map((u) => ({
        label: userDisplay(u),
        value: u.id,
      })),
    },
    {
      header: 'Target status',
      fieldKey: TARGET_STATUS_KEY,
      type: 'select',
      required: true,
      part: 'targetStatus',
      options: TARGET_STATUS_OPTIONS,
    },
  ];

  for (const field of fields) {
    if (!isImportableTemplateField(field)) continue;
    const fieldKey = getFieldPayloadKey(field);
    const required =
      Boolean(field.required) &&
      fieldKey !== 'msa_provide' &&
      field.id !== 'def-msa-provide';
    const options = liveOptions(field, lookups);

    if (field.type === 'daterange') {
      const isContractDates =
        fieldKey === 'contract_dates' || field.id === 'def-contract-dates';
      columns.push({
        header: field.startLabel?.trim() || `${field.label} start`,
        fieldKey,
        type: field.type,
        required: required || isContractDates,
        part: 'from',
        options: [],
      });
      columns.push({
        header: field.endLabel?.trim() || `${field.label} end`,
        fieldKey,
        type: field.type,
        required: required || isContractDates,
        part: 'to',
        options: [],
      });
      continue;
    }

    columns.push({
      header: field.label?.trim() || fieldKey,
      fieldKey,
      type: field.type,
      required: required || field.type === 'vendor',
      part: field.type === 'currency' ? 'amount' : 'value',
      options,
    });
  }

  return columns;
}

function excelHeader(column: ImportColumn): string {
  return column.required ? `${column.header} *` : column.header;
}

function headerLookupKey(value: string): string {
  return value.replace(/\s*\*+\s*$/, '').trim().toLowerCase();
}

function colLetter(index: number): string {
  let n = index;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

async function hideAndProtect(sheet: ExcelJS.Worksheet) {
  sheet.state = 'hidden';
  await sheet.protect('', {
    selectLockedCells: true,
    selectUnlockedCells: true,
  });
}

function yesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function downloadContractImportTemplate(
  template: { id: string; form_code: string; title: string; version: number },
  fields: FormField[],
  lookups: ImportLookups,
) {
  const columns = buildImportColumns(fields, lookups);
  const wb = new ExcelJS.Workbook();
  const data = wb.addWorksheet('Contracts');
  const meta = wb.addWorksheet('Template');

  data.addRow(columns.map((c) => excelHeader(c)));
  const headerRow = data.getRow(1);
  headerRow.font = { bold: true };
  headerRow.height = 22;
  columns.forEach((column, i) => {
    if (!column.required) return;
    const cell = headerRow.getCell(i + 1);
    cell.font = { bold: true, color: { argb: 'FFB42318' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFEF3C7' },
    };
  });
  data.views = [{ state: 'frozen', ySplit: 1 }];

  const sample = columns.map((c) => {
    if (c.part === 'to') return yesterdayIso();
    if (c.part === 'from') return '2020-01-01';
    return c.options[0]?.label ?? '';
  });
  data.addRow(sample);

  meta.addRow(['formTemplateId', template.id]);
  meta.addRow(['formCode', template.form_code]);
  meta.addRow(['title', template.title]);
  meta.addRow(['version', template.version]);
  meta.addRow([]);
  meta.addRow(['col', 'fieldKey', 'type', 'required', 'header', 'part']);
  columns.forEach((c, i) => {
    meta.addRow([
      i + 1,
      c.fieldKey,
      c.type,
      c.required ? '1' : '0',
      c.header,
      c.part,
    ]);
  });

  const optionStartCol = 8;
  let optionCol = optionStartCol;
  const optionCols: { column: ImportColumn; letter: string; count: number }[] =
    [];
  for (const column of columns) {
    if (column.options.length === 0) continue;
    const letter = colLetter(optionCol);
    meta.getCell(`${letter}1`).value = column.fieldKey + ':' + column.part;
    column.options.forEach((opt, i) => {
      meta.getCell(`${letter}${i + 2}`).value = opt.label;
      meta.getCell(`${colLetter(optionCol + 1)}${i + 2}`).value = opt.value;
    });
    optionCols.push({
      column,
      letter,
      count: column.options.length,
    });
    optionCol += 2;
  }

  for (let row = 2; row <= MAX_DATA_ROWS + 1; row++) {
    columns.forEach((column, i) => {
      const letter = colLetter(i + 1);
      const cell = data.getCell(`${letter}${row}`);
      if (column.part === 'from' || column.part === 'to') {
        cell.numFmt = 'yyyy-mm-dd';
        return;
      }
      const opt = optionCols.find(
        (o) =>
          o.column.fieldKey === column.fieldKey &&
          o.column.part === column.part,
      );
      if (!opt) return;
      const last = Math.max(opt.count, 1) + 1;
      cell.dataValidation = {
        type: 'list',
        allowBlank: !column.required,
        formulae: [`=Template!$${opt.letter}$2:$${opt.letter}$${last}`],
        showErrorMessage: true,
        errorTitle: 'Invalid value',
        error: `Select a value from the list for ${column.header}.`,
      };
    });
  }

  data.columns.forEach((col) => {
    col.width = 22;
  });
  meta.columns.forEach((col) => {
    col.width = 24;
  });

  await hideAndProtect(meta);

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'contract-import-template.xlsx';
  a.click();
  URL.revokeObjectURL(url);
}

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  if (typeof value === 'object' && 'text' in value) {
    return String(value.text ?? '').trim();
  }
  if (typeof value === 'object' && 'result' in value) {
    return cellText(value.result as ExcelJS.CellValue);
  }
  return String(value).trim();
}

function buildLabelLookup(sheet: ExcelJS.Worksheet): {
  maps: Map<string, Map<string, string>>;
  optionsByKey: Map<string, { label: string; value: string }[]>;
} {
  const maps = new Map<string, Map<string, string>>();
  const optionsByKey = new Map<string, { label: string; value: string }[]>();
  let col = 8;
  while (col < 80) {
    const key = cellText(sheet.getCell(1, col).value);
    if (!key) break;
    const map = new Map<string, string>();
    const options: { label: string; value: string }[] = [];
    for (let row = 2; row <= MAX_DATA_ROWS + 1; row++) {
      const label = cellText(sheet.getCell(row, col).value);
      const value = cellText(sheet.getCell(row, col + 1).value);
      if (!label) break;
      const resolved = value || label;
      map.set(label.toLowerCase(), resolved);
      options.push({ label, value: resolved });
    }
    maps.set(key, map);
    optionsByKey.set(key, options);
    col += 2;
  }
  return { maps, optionsByKey };
}

/** Preview keeps the name; API needs the user id. */
export function resolveOptionValue(
  raw: string,
  options: { label: string; value: string }[],
): string {
  const text = raw.trim();
  if (!text || options.length === 0) return text;
  const byValue = options.find((o) => o.value === text);
  if (byValue) return byValue.value;
  const lower = text.toLowerCase();
  const byLabel = options.find((o) => o.label.toLowerCase() === lower);
  return byLabel?.value ?? text;
}

/** Show requestor name in preview even if the cell already held a user id. */
export function displayOptionLabel(
  raw: string,
  options: { label: string; value: string }[],
): string {
  const text = raw.trim();
  if (!text || options.length === 0) return text;
  const byValue = options.find((o) => o.value === text);
  if (byValue) return byValue.label;
  const lower = text.toLowerCase();
  const byLabel = options.find((o) => o.label.toLowerCase() === lower);
  return byLabel?.label ?? text;
}

function readCatalog(sheet: ExcelJS.Worksheet): ImportColumn[] {
  const columns: ImportColumn[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber < 6) return;
    if (rowNumber === 6) return;
    const fieldKey = cellText(row.getCell(2).value);
    const header = cellText(row.getCell(5).value);
    const part = cellText(row.getCell(6).value) as ImportColumn['part'];
    if (!fieldKey || !header) return;
    columns.push({
      header,
      fieldKey,
      type: cellText(row.getCell(3).value),
      required: cellText(row.getCell(4).value) === '1',
      part: part || 'value',
      options: [],
    });
  });
  return columns;
}

export async function parseContractImportFile(
  file: File,
): Promise<ParsedContractImport> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const data = wb.getWorksheet('Contracts') ?? wb.worksheets[0];
  const meta = wb.getWorksheet('Template');
  if (!data) throw new Error('Workbook has no sheets.');
  if (!meta) {
    throw new Error(
      'Template sheet is missing. Download a new import template.',
    );
  }

  const formTemplateId = cellText(meta.getCell('B1').value);
  if (!formTemplateId) {
    throw new Error('formTemplateId is missing from the Template sheet.');
  }

  const columns = readCatalog(meta);
  if (columns.length === 0) {
    throw new Error('Template catalog is empty. Download a new template.');
  }

  const { maps, optionsByKey } = buildLabelLookup(meta);
  for (const column of columns) {
    column.options = optionsByKey.get(`${column.fieldKey}:${column.part}`) ?? [];
  }
  const headerRow = data.getRow(1);
  const headerIndex = new Map<string, number>();
  headerRow.eachCell({ includeEmpty: false }, (cell, col) => {
    headerIndex.set(headerLookupKey(cellText(cell.value)), col);
  });

  const rows: ContractImportValues[] = [];
  data.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const values: ContractImportValues = {};
    let any = false;
    for (const column of columns) {
      const col =
        headerIndex.get(headerLookupKey(column.header)) ??
        columns.indexOf(column) + 1;
      let raw = cellText(row.getCell(col).value);
      if (column.part === 'requestor' || column.part === 'targetStatus') {
        // Keep label in preview; map value→label when the cell already holds a code.
        raw = displayOptionLabel(raw, column.options);
      } else {
        const map = maps.get(`${column.fieldKey}:${column.part}`);
        if (map && raw) {
          raw = map.get(raw.toLowerCase()) ?? raw;
        }
      }
      values[colKey(column)] = raw;
      if (raw) any = true;
    }
    if (any) rows.push(values);
  });

  if (rows.length === 0) {
    throw new Error('No contract rows found in the file.');
  }
  return { formTemplateId, columns, rows };
}

export function msaProvideFromValues(
  values: ContractImportValues,
  columns: ImportColumn[],
): string {
  const column = columns.find(
    (c) =>
      c.part === 'value' &&
      (c.fieldKey === 'msa_provide' || c.fieldKey === 'def-msa-provide'),
  );
  if (!column) return '';
  return (values[colKey(column)] ?? '').trim().toLowerCase();
}

export function isMsaUploadRow(
  values: ContractImportValues,
  columns: ImportColumn[],
): boolean {
  return msaProvideFromValues(values, columns) === 'yes';
}

export function valuesToApiItem(
  values: ContractImportValues,
  columns: ImportColumn[],
  fields: FormField[],
): ImportContractApiItem {
  const payload: Record<string, unknown> = {};
  let vendorCode = '';
  let departmentCode = '';
  let requestorUserId = '';
  let targetStatus: string | undefined;
  let contractStartDate = '';
  let contractEndDate = '';
  let amount = '';
  let currency = '';

  const typeByKey = new Map(fields.map((f) => [getFieldPayloadKey(f), f]));

  for (const column of columns) {
    const raw = (values[colKey(column)] ?? '').trim();
    if (column.part === 'requestor') {
      requestorUserId = resolveOptionValue(raw, column.options);
      continue;
    }
    if (column.part === 'targetStatus') {
      const resolved = resolveOptionValue(raw, column.options).trim().toLowerCase();
      targetStatus = resolved || undefined;
      continue;
    }
    const field = typeByKey.get(column.fieldKey);
    if (column.part === 'from') {
      const prev = (payload[column.fieldKey] as { from?: string; to?: string }) ?? {};
      payload[column.fieldKey] = { ...prev, from: raw };
      if (
        column.fieldKey === 'contract_dates' ||
        field?.id === 'def-contract-dates'
      ) {
        contractStartDate = raw;
      }
      continue;
    }
    if (column.part === 'to') {
      const prev = (payload[column.fieldKey] as { from?: string; to?: string }) ?? {};
      payload[column.fieldKey] = { ...prev, from: prev.from ?? '', to: raw };
      if (
        column.fieldKey === 'contract_dates' ||
        field?.id === 'def-contract-dates'
      ) {
        contractEndDate = raw;
      }
      continue;
    }
    if (column.part === 'amount') {
      const code = field?.currencyCode || 'USD';
      payload[column.fieldKey] = { amount: raw, currency: code };
      if (column.fieldKey === 'budget_value' || field?.id === 'def-budget-value') {
        amount = raw;
        currency = code;
      }
      continue;
    }
    if (column.type === 'vendor') vendorCode = raw;
    if (column.type === 'department') departmentCode = raw;
    payload[column.fieldKey] = raw;
  }

  const provide = msaProvideFromValues(values, columns);
  const msaDocumentsNeeded =
    provide === 'yes' ? 'no' : provide === 'no' ? 'yes' : undefined;

  return {
    payload,
    vendorCode,
    departmentCode: departmentCode || undefined,
    requestorUserId: requestorUserId || undefined,
    contractStartDate: contractStartDate || undefined,
    contractEndDate: contractEndDate || undefined,
    contractValue: amount ? { amount, currency: currency || undefined } : undefined,
    msaDocumentsNeeded,
    targetStatus,
  };
}

export { colKey, REQUESTOR_KEY, TARGET_STATUS_KEY };
