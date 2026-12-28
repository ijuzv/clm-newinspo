export interface FileRef {
  path: string;
  name: string;
  size: number;
  type: string;
}

export const DEFAULT_MAX_FILES = 10;

function isFileRefLike(value: unknown): value is FileRef {
  return (
    !!value &&
    typeof value === 'object' &&
    'path' in value &&
    typeof (value as FileRef).path === 'string' &&
    String((value as FileRef).path).trim().length > 0
  );
}

/** Always returns FileRef[]. Legacy single object → [obj]. */
export function normalizeFileRefs(value: unknown): FileRef[] {
  if (Array.isArray(value)) {
    return value.filter(isFileRefLike).map((r) => ({
      path: String(r.path),
      name: String(r.name ?? ''),
      size: Number(r.size ?? 0),
      type: String(r.type ?? ''),
    }));
  }
  if (isFileRefLike(value)) {
    return [
      {
        path: String(value.path),
        name: String(value.name ?? ''),
        size: Number(value.size ?? 0),
        type: String(value.type ?? ''),
      },
    ];
  }
  return [];
}

export function clampFileRefs(
  refs: FileRef[],
  opts: { multiple?: boolean; maxFiles?: number } = {},
): FileRef[] {
  const max = opts.multiple
    ? Math.max(1, opts.maxFiles ?? DEFAULT_MAX_FILES)
    : 1;
  return refs.slice(0, max);
}
