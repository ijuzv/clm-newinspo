/** Format invitation clarification counts from GET /rfp/:id/detail. */
export function formatInvitationClarificationLabel(
  unanswered: number,
  answered: number,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string | null {
  const open = unanswered > 0;
  const closed = answered > 0;
  if (!open && !closed) return null;
  const parts: string[] = [];
  if (open) {
    parts.push(
      t('rfp:sim.clarifications.openCount', {
        count: unanswered,
        defaultValue: '{{count}} Open',
      }),
    );
  }
  if (closed) {
    parts.push(
      t('rfp:sim.clarifications.closedCount', {
        count: answered,
        defaultValue: '{{count}} Closed',
      }),
    );
  }
  return parts.join(', ');
}
