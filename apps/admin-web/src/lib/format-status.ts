export function normalizeStatus(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

export function formatStatusLabel(value?: string | null): string {
  const compact = value?.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!compact) return '';

  const sentenceCase =
    compact === compact.toUpperCase() || compact === compact.toLowerCase()
      ? compact.toLocaleLowerCase()
      : compact;

  return sentenceCase.charAt(0).toLocaleUpperCase() + sentenceCase.slice(1);
}
