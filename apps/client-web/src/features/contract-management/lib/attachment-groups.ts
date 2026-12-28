import type {
  FormSubmissionAttachments,
  FormSubmissionDetailField,
} from '../types.js';

export type AttachmentFileItem = {
  id: string;
  name: string;
  downloadUrl: string | null;
};

export type AttachmentGroup = {
  key: string;
  label: string;
  files: AttachmentFileItem[];
};

function fileNameFromPath(path: string): string {
  const segment = path.split('/').pop() ?? path;
  return segment || path;
}

/** Collect MSA, signed, attachments.files, and file-type detail fields into labeled groups. */
export function buildAttachmentGroups(
  attachments: FormSubmissionAttachments,
  details: FormSubmissionDetailField[],
  labels: { msa: string; signed: string },
): AttachmentGroup[] {
  const groups: AttachmentGroup[] = [];
  const seenUrls = new Set<string>();

  function pushGroup(key: string, label: string, files: AttachmentFileItem[]) {
    const unique = files.filter((f) => {
      if (!f.downloadUrl) return true;
      if (seenUrls.has(f.downloadUrl)) return false;
      seenUrls.add(f.downloadUrl);
      return true;
    });
    if (!unique.length) return;
    groups.push({ key, label, files: unique });
  }

  if (attachments.msaDocumentUrl) {
    pushGroup('msa', labels.msa, [
      {
        id: 'msa',
        name: fileNameFromPath(attachments.msaDocumentUrl),
        downloadUrl: attachments.msaDocumentUrl,
      },
    ]);
  }

  if (attachments.signedDocumentUrl) {
    pushGroup('signed', labels.signed, [
      {
        id: 'signed',
        name: fileNameFromPath(attachments.signedDocumentUrl),
        downloadUrl: attachments.signedDocumentUrl,
      },
    ]);
  }

  const labelByFieldKey = new Map(
    details
      .filter((d) => d.fieldKey)
      .map((d) => [d.fieldKey, d.label?.trim() || d.fieldKey] as const),
  );

  const byField = new Map<string, AttachmentFileItem[]>();
  for (const f of attachments.files ?? []) {
    if (!f.downloadUrl) continue;
    if (
      f.kind === 'msa' ||
      f.kind === 'msa_generated' ||
      f.downloadUrl === attachments.msaDocumentUrl ||
      f.downloadUrl === attachments.signedDocumentUrl
    ) {
      continue;
    }
    const key = f.fieldKey?.trim() || f.kind || f.id;
    const list = byField.get(key) ?? [];
    list.push({
      id: f.id,
      name: f.originalFileName?.trim() || f.fieldKey || f.kind || f.id,
      downloadUrl: f.downloadUrl,
    });
    byField.set(key, list);
  }

  for (const [key, files] of byField) {
    pushGroup(key, labelByFieldKey.get(key) ?? key, files);
  }

  for (const detail of details) {
    if (detail.type !== 'file') continue;
    const value = detail.value;
    const refs: Array<{ path?: string; name?: string }> = Array.isArray(value)
      ? (value as Array<{ path?: string; name?: string }>)
      : [];
    const files: AttachmentFileItem[] = [];
    for (let i = 0; i < refs.length; i++) {
      const ref = refs[i];
      const path = typeof ref?.path === 'string' ? ref.path : null;
      if (!path) continue;
      files.push({
        id: `${detail.fieldKey}-${i}`,
        name: ref.name?.trim() || fileNameFromPath(path),
        downloadUrl: path.startsWith('http') ? path : null,
      });
    }
    if (files.length) {
      pushGroup(
        detail.fieldKey || `detail-${groups.length}`,
        detail.label?.trim() || detail.fieldKey,
        files,
      );
    }
  }

  return groups;
}

export function countAttachmentFiles(groups: AttachmentGroup[]): number {
  return groups.reduce((n, g) => n + g.files.length, 0);
}
