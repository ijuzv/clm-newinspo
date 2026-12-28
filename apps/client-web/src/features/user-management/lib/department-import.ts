import * as XLSX from 'xlsx';

export type DepartmentImportRow = {
  name: string;
  description: string;
};

const TEMPLATE_HEADERS = ['Name', 'Description'] as const;

/** Download a blank Excel template for department import. */
export function downloadDepartmentImportTemplate() {
  const sheet = XLSX.utils.aoa_to_sheet([
    [...TEMPLATE_HEADERS],
    ['Engineering', 'Product engineering team'],
  ]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Departments');
  XLSX.writeFile(book, 'department-import-template.xlsx');
}

/**
 * Parse an uploaded Excel/CSV file into department rows.
 * Expects headers Name and Description (case-insensitive).
 */
export async function parseDepartmentImportFile(
  file: File,
): Promise<DepartmentImportRow[]> {
  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Workbook has no sheets.');
  }
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  if (rows.length === 0) {
    throw new Error('No data rows found in the file.');
  }
  const mapped = rows.map((row) => {
    const keys = Object.keys(row);
    const nameKey = keys.find((k) => k.trim().toLowerCase() === 'name') ?? '';
    const descKey =
      keys.find((k) => k.trim().toLowerCase() === 'description') ?? '';
    return {
      name: String(nameKey ? (row[nameKey] ?? '') : '').trim(),
      description: String(descKey ? (row[descKey] ?? '') : '').trim(),
    };
  });
  const filtered = mapped.filter(
    (r) => r.name.length > 0 || r.description.length > 0,
  );
  if (filtered.length === 0) {
    throw new Error('No department rows found in the file.');
  }
  return filtered;
}
