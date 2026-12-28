import ExcelJS from 'exceljs';

export type UserImportSheetRow = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  employeeId: string;
  departmentCode: string;
  roleCodes: string[];
  primaryManagerEmail: string;
  secondaryManagerEmail: string;
};

export type CodeOption = { code: string; name: string };

export type ManagerOption = { email: string; name: string };

const USERS_HEADERS = [
  'First Name',
  'Last Name',
  'Email',
  'Phone',
  'Employee ID',
  'Department',
  'Role 1',
  'Role 2',
  'Role 3',
  'Role 4',
  'Role 5',
  'Primary Manager',
  'Secondary Manager',
] as const;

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

function managerDisplay(name: string, email: string) {
  return `${name} (${email})`;
}

/** Extract email from "Name (email)" or return raw if it looks like an email. */
function extractManagerEmail(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\(([^)]+@[^)]+)\)\s*$/);
  if (match?.[1]) return match[1].trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed.toLowerCase();
  return trimmed;
}

/** Build name/code → code lookup from a reference sheet (Code | Name). */
function buildCodeLookup(
  sheet: ExcelJS.Worksheet | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  if (!sheet) return map;
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const code = cellText(row.getCell(1).value);
    const name = cellText(row.getCell(2).value);
    if (code) {
      map.set(code.toLowerCase(), code);
      if (name) map.set(name.toLowerCase(), code);
    }
  });
  return map;
}

/** Build display/email/name → email lookup from Managers sheet. */
function buildManagerLookup(
  sheet: ExcelJS.Worksheet | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  if (!sheet) return map;
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const email = cellText(row.getCell(1).value).toLowerCase();
    const name = cellText(row.getCell(2).value);
    const display = cellText(row.getCell(3).value);
    if (!email) return;
    map.set(email, email);
    if (name) map.set(name.toLowerCase(), email);
    if (display) map.set(display.toLowerCase(), email);
  });
  return map;
}

function resolveToCode(value: string, lookup: Map<string, string>): string {
  const key = value.trim().toLowerCase();
  if (!key) return '';
  return lookup.get(key) ?? value.trim();
}

function resolveManagerEmail(
  value: string,
  lookup: Map<string, string>,
): string {
  const extracted = extractManagerEmail(value);
  if (!extracted) return '';
  return lookup.get(extracted) ?? lookup.get(extracted.toLowerCase()) ?? extracted;
}

async function hideAndProtect(sheet: ExcelJS.Worksheet) {
  sheet.state = 'hidden';
  await sheet.protect('', {
    selectLockedCells: true,
    selectUnlockedCells: true,
  });
}

/** Build and download the multi-sheet import template with name dropdowns. */
export async function downloadUserImportTemplate(
  departments: CodeOption[],
  roles: CodeOption[],
  managers: ManagerOption[],
) {
  const wb = new ExcelJS.Workbook();
  const users = wb.addWorksheet('Users');
  const depts = wb.addWorksheet('Departments');
  const rolesSheet = wb.addWorksheet('Roles');
  const managersSheet = wb.addWorksheet('Managers');

  users.addRow([...USERS_HEADERS]);
  users.getRow(1).font = { bold: true };
  users.addRow([
    'Jane',
    'Doe',
    'jane.doe@example.com',
    '',
    '',
    departments[0]?.name ?? 'Engineering',
    roles[0]?.name ?? 'Manager',
    roles[1]?.name ?? '',
    '',
    '',
    '',
    managers[0] ? managerDisplay(managers[0].name, managers[0].email) : '',
    '',
  ]);

  depts.addRow(['Code', 'Name']);
  depts.getRow(1).font = { bold: true };
  for (const d of departments) {
    depts.addRow([d.code, d.name]);
  }

  rolesSheet.addRow(['Code', 'Name']);
  rolesSheet.getRow(1).font = { bold: true };
  for (const r of roles) {
    rolesSheet.addRow([r.code, r.name]);
  }

  managersSheet.addRow(['Email', 'Name', 'Display']);
  managersSheet.getRow(1).font = { bold: true };
  for (const m of managers) {
    managersSheet.addRow([
      m.email,
      m.name,
      managerDisplay(m.name, m.email),
    ]);
  }

  const deptCount = Math.max(departments.length, 1);
  const roleCount = Math.max(roles.length, 1);
  const managerCount = Math.max(managers.length, 1);
  const deptRange = `Departments!$B$2:$B$${deptCount + 1}`;
  const roleRange = `Roles!$B$2:$B$${roleCount + 1}`;
  const managerRange = `Managers!$C$2:$C$${managerCount + 1}`;

  for (let row = 2; row <= MAX_DATA_ROWS + 1; row++) {
    users.getCell(`F${row}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`=${deptRange}`],
      showErrorMessage: true,
      errorTitle: 'Invalid department',
      error: 'Select a department name from the list.',
    };
    for (const col of ['G', 'H', 'I', 'J', 'K'] as const) {
      users.getCell(`${col}${row}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`=${roleRange}`],
        showErrorMessage: true,
        errorTitle: 'Invalid role',
        error: 'Select a role name from the list.',
      };
    }
    for (const col of ['L', 'M'] as const) {
      users.getCell(`${col}${row}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`=${managerRange}`],
        showErrorMessage: true,
        errorTitle: 'Invalid manager',
        error: 'Select a manager from the list.',
      };
    }
  }

  users.columns.forEach((col) => {
    col.width = 18;
  });
  depts.columns.forEach((col) => {
    col.width = 24;
  });
  rolesSheet.columns.forEach((col) => {
    col.width = 24;
  });
  managersSheet.columns.forEach((col) => {
    col.width = 28;
  });

  await hideAndProtect(depts);
  await hideAndProtect(rolesSheet);
  await hideAndProtect(managersSheet);

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'user-import-template.xlsx';
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Parse the Users sheet into import rows.
 * Department/role/manager cells may be display labels; resolved via reference sheets.
 */
export async function parseUserImportFile(
  file: File,
  liveOptions?: {
    departments: CodeOption[];
    roles: CodeOption[];
    managers: ManagerOption[];
  },
): Promise<UserImportSheetRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const sheet = wb.getWorksheet('Users') ?? wb.worksheets[0];
  if (!sheet) {
    throw new Error('Workbook has no sheets.');
  }

  const deptLookup = buildCodeLookup(wb.getWorksheet('Departments'));
  const roleLookup = buildCodeLookup(wb.getWorksheet('Roles'));
  const managerLookup = buildManagerLookup(wb.getWorksheet('Managers'));
  for (const d of liveOptions?.departments ?? []) {
    deptLookup.set(d.code.toLowerCase(), d.code);
    deptLookup.set(d.name.toLowerCase(), d.code);
  }
  for (const r of liveOptions?.roles ?? []) {
    roleLookup.set(r.code.toLowerCase(), r.code);
    roleLookup.set(r.name.toLowerCase(), r.code);
  }
  for (const m of liveOptions?.managers ?? []) {
    const email = m.email.toLowerCase();
    managerLookup.set(email, email);
    managerLookup.set(m.name.toLowerCase(), email);
    managerLookup.set(managerDisplay(m.name, m.email).toLowerCase(), email);
  }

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

  const firstNameCol = findCol(['first name']);
  const lastNameCol = findCol(['last name']);
  const emailCol = findCol(['email']);
  const phoneCol = findCol(['phone']);
  const employeeCol = findCol(['employee id', 'employeeid']);
  const deptCol = findCol(['department', 'department code']);
  const roleCols = [1, 2, 3, 4, 5].map((n) => findCol([`role ${n}`]));
  const primaryMgrCol = findCol(['primary manager']);
  const secondaryMgrCol = findCol(['secondary manager']);

  if (firstNameCol < 0 || lastNameCol < 0 || emailCol < 0 || deptCol < 0) {
    throw new Error(
      'Users sheet must include First Name, Last Name, Email, and Department columns.',
    );
  }

  const rows: UserImportSheetRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const firstName = cellText(row.getCell(firstNameCol).value);
    const lastName = cellText(row.getCell(lastNameCol).value);
    const email = cellText(row.getCell(emailCol).value);
    const phone = phoneCol > 0 ? cellText(row.getCell(phoneCol).value) : '';
    const employeeId =
      employeeCol > 0 ? cellText(row.getCell(employeeCol).value) : '';
    const departmentRaw = cellText(row.getCell(deptCol).value);
    const departmentCode = resolveToCode(departmentRaw, deptLookup);
    const roleCodes = roleCols
      .filter((c) => c > 0)
      .map((c) => resolveToCode(cellText(row.getCell(c).value), roleLookup))
      .filter(Boolean);
    const primaryManagerEmail =
      primaryMgrCol > 0
        ? resolveManagerEmail(
            cellText(row.getCell(primaryMgrCol).value),
            managerLookup,
          )
        : '';
    const secondaryManagerEmail =
      secondaryMgrCol > 0
        ? resolveManagerEmail(
            cellText(row.getCell(secondaryMgrCol).value),
            managerLookup,
          )
        : '';

    if (
      !firstName &&
      !lastName &&
      !email &&
      !phone &&
      !employeeId &&
      !departmentCode &&
      roleCodes.length === 0 &&
      !primaryManagerEmail &&
      !secondaryManagerEmail
    ) {
      return;
    }

    rows.push({
      firstName,
      lastName,
      email,
      phone,
      employeeId,
      departmentCode,
      roleCodes,
      primaryManagerEmail,
      secondaryManagerEmail,
    });
  });

  if (rows.length === 0) {
    throw new Error('No user rows found in the file.');
  }
  return rows;
}
