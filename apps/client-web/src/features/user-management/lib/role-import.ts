import ExcelJS from 'exceljs';

export type RolePermissionPresetOption = {
  code: string;
  name: string;
};

/** Frontend-only preset labels (permission expansion stays on the API). */
export const ROLE_IMPORT_PRESETS: RolePermissionPresetOption[] = [
  { code: 'requestor', name: 'Requestor' },
  { code: 'approver', name: 'Approver' },
  // { code: 'admin', name: 'Admin' },
  // { code: 'delegate_user', name: 'Delegate user' },
  // { code: 'reporting_manager', name: 'Reporting Manager' },
];

export type RoleImportSheetRow = {
  name: string;
  description: string;
  permissionPreset: string;
};

const MAX_DATA_ROWS = 500;

function headerKey(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  if (typeof value === 'object' && 'text' in value) {
    return String(value.text ?? '').trim();
  }
  if (typeof value === 'object' && 'result' in value) {
    return String(value.result ?? '').trim();
  }
  return String(value).trim();
}

function resolvePresetInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const byCode = ROLE_IMPORT_PRESETS.find(
    (p) => p.code.toLowerCase() === trimmed.toLowerCase(),
  );
  if (byCode) return byCode.code;
  const byName = ROLE_IMPORT_PRESETS.find(
    (p) => p.name.toLowerCase() === trimmed.toLowerCase(),
  );
  return byName?.code ?? trimmed;
}

export async function downloadRoleImportTemplate() {
  const wb = new ExcelJS.Workbook();
  const roles = wb.addWorksheet('Roles');
  const presets = wb.addWorksheet('PermissionPresets');

  roles.addRow(['Name', 'Description', 'Permission']);
  roles.getRow(1).font = { bold: true };
  roles.addRow(['Contract Requestor', '', 'Requestor']);

  presets.addRow(['Code', 'Name']);
  presets.getRow(1).font = { bold: true };
  for (const p of ROLE_IMPORT_PRESETS) {
    presets.addRow([p.code, p.name]);
  }

  const presetRange = `PermissionPresets!$B$2:$B$${ROLE_IMPORT_PRESETS.length + 1}`;
  for (let row = 2; row <= MAX_DATA_ROWS + 1; row++) {
    roles.getCell(`C${row}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`=${presetRange}`],
      showErrorMessage: true,
      errorTitle: 'Invalid permission',
      error: 'Select a permission preset from the list.',
    };
  }

  roles.columns.forEach((col) => {
    col.width = 22;
  });
  presets.columns.forEach((col) => {
    col.width = 22;
  });

  presets.state = 'hidden';
  await presets.protect('', {
    selectLockedCells: true,
    selectUnlockedCells: true,
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'role-import-template.xlsx';
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseRoleImportFile(
  file: File,
): Promise<RoleImportSheetRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const sheet = wb.getWorksheet('Roles') ?? wb.worksheets[0];
  if (!sheet) throw new Error('Workbook has no sheets.');

  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = headerKey(cell.value);
  });

  const findCol = (aliases: string[]) => {
    for (let i = 1; i < headers.length; i++) {
      if (aliases.includes(headers[i])) return i;
    }
    return -1;
  };

  const nameCol = findCol(['name']);
  const descCol = findCol(['description']);
  const permCol = findCol(['permission', 'permission preset', 'permissions']);

  if (nameCol < 0 || permCol < 0) {
    throw new Error(
      'Roles sheet must include Name and Permission columns.',
    );
  }

  const rows: RoleImportSheetRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const name = cellText(row.getCell(nameCol).value);
    const description =
      descCol > 0 ? cellText(row.getCell(descCol).value) : '';
    const permissionPreset = resolvePresetInput(
      cellText(row.getCell(permCol).value),
    );
    if (!name && !description && !permissionPreset) return;
    rows.push({ name, description, permissionPreset });
  });

  if (rows.length === 0) {
    throw new Error('No role rows found in the file.');
  }
  return rows;
}

/** Client-side preview of generated role code (matches API toLowerSnake). */
export function previewRoleCode(name: string): string {
  const slug = name
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .toLowerCase();
  return (slug || 'item').slice(0, 50);
}
