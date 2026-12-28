import type {
  RfpDetailAttachment,
  RfpDetailField,
} from '../api/rfp-form-api.js';

export type RfpAttachmentFile = {
  id: string;
  name: string;
  downloadUrl: string | null;
};

export type RfpAttachmentGroup = {
  fieldKey: string;
  label: string;
  files: RfpAttachmentFile[];
};

function humanizeFieldKey(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Group API attachments by fieldKey — multi-upload fields become multiple files. */
export function buildRfpAttachmentGroups(
  attachments: RfpDetailAttachment[],
  details: RfpDetailField[] = [],
): RfpAttachmentGroup[] {
  const labelByKey = new Map(
    details
      .filter((d) => d.fieldKey)
      .map((d) => [d.fieldKey, d.label?.trim() || d.fieldKey] as const),
  );

  const byKey = new Map<string, RfpAttachmentFile[]>();
  for (const a of attachments) {
    if (a.kind !== 'field') continue;
    const key = a.fieldKey?.trim() || a.id;
    const list = byKey.get(key) ?? [];
    list.push({
      id: a.id,
      name:
        a.originalFileName?.trim() ||
        (a.fieldKey?.trim() ? humanizeFieldKey(a.fieldKey) : '') ||
        'Document',
      downloadUrl: a.downloadUrl,
    });
    byKey.set(key, list);
  }

  return [...byKey.entries()].map(([fieldKey, files]) => ({
    fieldKey,
    label: labelByKey.get(fieldKey) || humanizeFieldKey(fieldKey),
    files,
  }));
}

export function countRfpAttachmentFiles(groups: RfpAttachmentGroup[]): number {
  return groups.reduce((n, g) => n + g.files.length, 0);
}
