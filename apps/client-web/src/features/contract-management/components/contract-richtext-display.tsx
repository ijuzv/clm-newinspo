import { isRichTextEmpty } from '../../form-builder/lib/rich-text-empty.js';

/** Same prose classes as RfpDetailsCard / ProposalAnswersCard. */
export const CONTRACT_RICH_PROSE =
  'text-sm leading-relaxed font-medium text-foreground [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_h1]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:leading-tight [&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:leading-snug [&_h3]:my-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:leading-snug [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_li_p]:my-0 [&_a]:cursor-pointer [&_a]:text-primary [&_a]:underline [&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through [&_mark]:rounded-sm [&_mark]:px-0.5';

/** Full-width cell in the 3-col detail grid (richtext only). */
export const CONTRACT_RICH_WIDE_CLASS = 'min-w-0 sm:col-span-2 lg:col-span-3';

/** Raw HTML for richtext fields; null when empty or not richtext. */
export function contractRichHtml(
  type: string | null | undefined,
  value: unknown,
): string | null {
  if (type !== 'richtext' || typeof value !== 'string') return null;
  if (isRichTextEmpty(value)) return null;
  return value;
}
