export type ProposalHistoryItem = {
  id: string;
  type: 'INSERT' | 'UPDATE';
  label: string;
  at: string;
  actorName: string | null;
  actorEmail: string | null;
  status: string | null;
  proposalAmount: number;
  currency: string | null;
};

export function mapProposalHistoryLabel(actionType: string): string {
  const key = actionType.trim().toUpperCase();
  switch (key) {
    case 'INSERT':
      return 'Created';
    case 'UPDATE':
      return 'Updated';
    default:
      return key;
  }
}

export function mapProposalHistoryRow(
  row: Record<string, unknown>,
): ProposalHistoryItem {
  const historyAt = row['historyAt'] ?? row['history_at'];
  const at =
    historyAt instanceof Date
      ? historyAt.toISOString()
      : historyAt != null
        ? new Date(String(historyAt)).toISOString()
        : new Date(0).toISOString();

  return {
    id: String(row['id'] ?? ''),
    type: (String(row['actionType'] ?? 'UPDATE').toUpperCase() as 'INSERT' | 'UPDATE'),
    label: mapProposalHistoryLabel(String(row['actionType'] ?? 'UPDATE')),
    at,
    actorName: pickString(row, ['userName', 'user_name']),
    actorEmail: pickString(row, ['userEmail', 'user_email']),
    status: pickString(row, ['status']),
    proposalAmount: Number(row['proposalAmount'] ?? row['proposal_amount'] ?? 0),
    currency: pickString(row, ['currency']),
  };
}

function pickString(
  row: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}
