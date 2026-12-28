export type FileAcceptOption = {
  value: string;
  label: string;
  accept: string;
};

/** Presets for HTML `accept` on file fields (extensions + MIME where useful). */
export const FILE_ACCEPT_OPTIONS: FileAcceptOption[] = [
  { value: 'pdf', label: 'PDF', accept: 'application/pdf,.pdf' },
  {
    value: 'word',
    label: 'Word (.doc, .docx)',
    accept:
      'application/msword,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx',
  },
  {
    value: 'excel',
    label: 'Excel (.xls, .xlsx)',
    accept:
      'application/vnd.ms-excel,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx',
  },
  { value: 'png', label: 'PNG', accept: 'image/png,.png' },
  { value: 'jpeg', label: 'JPEG (.jpg, .jpeg)', accept: 'image/jpeg,.jpg,.jpeg' },
  { value: 'txt', label: 'Text (.txt)', accept: 'text/plain,.txt' },
  { value: 'images', label: 'All images', accept: 'image/*' },
];

function acceptTokens(accept: string): string[] {
  return accept
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function parseFileAcceptValues(accept?: string): string[] {
  if (!accept?.trim()) return [];
  const tokens = new Set(acceptTokens(accept));
  return FILE_ACCEPT_OPTIONS.filter((opt) => {
    const optTokens = acceptTokens(opt.accept);
    if (optTokens.every((t) => tokens.has(t))) return true;
    const exts = optTokens.filter((t) => t.startsWith('.'));
    if (exts.length > 0 && exts.every((t) => tokens.has(t))) return true;
    return optTokens.some((t) => t.includes('*') && tokens.has(t));
  }).map((opt) => opt.value);
}

export function formatFileAccept(values: string[]): string {
  const parts = new Set<string>();
  for (const v of values) {
    const opt = FILE_ACCEPT_OPTIONS.find((o) => o.value === v);
    if (opt) acceptTokens(opt.accept).forEach((t) => parts.add(t));
  }
  return [...parts].join(',');
}
