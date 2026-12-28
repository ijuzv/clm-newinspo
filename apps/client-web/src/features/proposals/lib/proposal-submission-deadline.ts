/** True when the RFP submission deadline date has not ended yet (end of day UTC). */
export function isRfpSubmissionDeadlineOpen(
  deadlineRaw: string | null | undefined,
): boolean {
  if (!deadlineRaw?.trim()) return false;
  const deadline = new Date(`${deadlineRaw.slice(0, 10)}T23:59:59.999Z`);
  if (Number.isNaN(deadline.getTime())) return false;
  return deadline.getTime() >= Date.now();
}
