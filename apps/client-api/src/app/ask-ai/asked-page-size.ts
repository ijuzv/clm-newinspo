/**
 * List size from the user sentence. The model does not choose it.
 * "all" / "fully" / "everything" asks for the cap. Fewer rows still return as the full set.
 */
export function askedAskAiPageSize(message: string, max = 100): number {
  if (/\b(?:all|fully|everything)\b/i.test(message)) return max;
  const match =
    message.match(/\b(?:top|first|last|give(?: me)?|show(?: me)?|list)\s+(\d{1,3})\b/i) ??
    message.match(/\b(\d{1,3})\s+(?:rfps?|proposals?|contracts?|vendors?|records?|rows?|results?|items?)\b/i);
  const count = Number(match?.[1]);
  if (!Number.isFinite(count) || count < 1) return 10;
  return Math.min(count, max);
}
