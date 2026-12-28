const UUID_FILE_PREFIX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i;

const DISPLAY_NAME_MAX = 36;

/** Strip upload UUID prefix and shorten for chip display. */
export function clarificationDisplayFileName(
  raw: string | null | undefined,
  max = DISPLAY_NAME_MAX,
): string {
  const trimmed = raw?.trim() || 'Attachment';
  const withoutUuid = trimmed.replace(UUID_FILE_PREFIX, '');
  if (withoutUuid.length <= max) return withoutUuid;
  const dot = withoutUuid.lastIndexOf('.');
  if (dot > 0 && withoutUuid.length - dot <= 8) {
    const ext = withoutUuid.slice(dot);
    const baseMax = Math.max(1, max - ext.length - 1);
    return `${withoutUuid.slice(0, baseMax)}…${ext}`;
  }
  return `${withoutUuid.slice(0, max - 1)}…`;
}
