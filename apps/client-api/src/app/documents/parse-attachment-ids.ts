const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Collect attachment ids from valueText (JSON array or single uuid). */
export function parseAttachmentIds(
  valueText: string | null | undefined,
  valueAttachmentId: string | null | undefined,
): string[] {
  const ids = new Set<string>();
  if (valueAttachmentId && UUID_RE.test(valueAttachmentId)) {
    ids.add(valueAttachmentId);
  }
  const raw = valueText?.trim();
  if (!raw) return [...ids];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === 'string' && UUID_RE.test(item)) ids.add(item);
      }
      return [...ids];
    }
  } catch {
    // ponytail: valueText may be a bare uuid
  }
  if (UUID_RE.test(raw)) ids.add(raw);
  return [...ids];
}
