/** TipTap empty doc is still HTML like `<p></p>` — not a real value. */
export function isRichTextEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value !== 'string') return true;
  const html = value.trim();
  if (!html) return true;
  if (
    html === '<p></p>' ||
    html === '<p><br></p>' ||
    html === '<p><br/></p>'
  ) {
    return true;
  }
  const text = html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length === 0;
}
