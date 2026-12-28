type FileField = {
  id: string;
  type: string | null;
  fieldKey: string | null;
};

export type PayloadFileRef = {
  fieldKey: string;
  fileKey: string;
  originalFileName: string | null;
  contentType: string | null;
  sizeBytes: number | null;
};

export function collectPayloadFiles(
  fields: FileField[],
  payload: Record<string, unknown>,
): PayloadFileRef[] {
  const out: PayloadFileRef[] = [];
  for (const field of fields) {
    if (field.type !== 'file') continue;
    const key = field.fieldKey?.trim() || field.id;
    const raw = payload[key] ?? payload[field.id];
    const list = Array.isArray(raw) ? raw : raw != null ? [raw] : [];
    for (const item of list) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const fileKey = String(rec.path ?? rec.fileKey ?? '').trim();
      if (!fileKey) continue;
      const sizeRaw = rec.size ?? rec.sizeInBytes;
      const sizeBytes =
        typeof sizeRaw === 'number'
          ? sizeRaw
          : typeof sizeRaw === 'string' && sizeRaw.trim()
            ? Number(sizeRaw)
            : null;
      out.push({
        fieldKey: key,
        fileKey,
        originalFileName:
          String(rec.name ?? rec.originalFileName ?? '').trim() || null,
        contentType: String(rec.type ?? rec.fileType ?? '').trim() || null,
        sizeBytes:
          sizeBytes != null && Number.isFinite(sizeBytes) ? sizeBytes : null,
      });
    }
  }
  return out;
}
