import { mapWorkflowLevelStatus } from './actions.builder.js';

/** UI label for a row from forms.get_submission_activity_history (form + approval audit). */
export function mapActivityHistoryLabel(status: string): string {
  const key = status.trim().toLowerCase();
  switch (key) {
    case 'initiated':
      return 'Initiated';
    case 'reinitiated':
      return 'Reinitiated';
    case 'draft':
      return 'Draft';
    case 'submitted':
      return 'Submitted';
    case 'review':
      return 'In review';
    case 'referback':
    case 'refer_back': // legacy rows before V33 alignment
      return 'Refer back';
    case 'rejected':
    case 'reject': // legacy approvalStatus before V47
      return 'Rejected';
    case 'approved':
      return 'Approved';
    case 'esign-initiated':
      return 'E-sign initiated';
    case 'completed':
      return 'Completed';
    case 'executed':
      return 'Executed';
    default:
      return mapWorkflowLevelStatus(status);
  }
}

export type FormDetailActivityItem = {
  id: string;
  type: string;
  label: string;
  at: string;
  actorName: string | null;
  actorRole: string | null;
  actorDepartment: string | null;
  comments: string | null;
};

/** Normalizes Prisma/pg column casing from forms.get_submission_activity_history. */
export function mapActivityHistoryRow(
  row: Record<string, unknown>,
): FormDetailActivityItem {
  const id = String(row['submissionid'] ?? row['submissionId'] ?? '');
  const status = String(row['status'] ?? '');
  const activityOn = row['activity_on'] ?? row['activityOn'];
  const at =
    activityOn instanceof Date
      ? activityOn.toISOString()
      : activityOn != null
        ? new Date(String(activityOn)).toISOString()
        : new Date(0).toISOString();

  const userName = pickString(row, ['userName', 'username']);
  const actorDepartment = pickString(row, ['Department', 'department']);
  const actorRole = pickString(row, ['Role', 'role']);
  const comments = pickString(row, ['comments', 'Comments']);

  return {
    id,
    type: status,
    label: mapActivityHistoryLabel(status),
    at,
    actorName: userName,
    actorRole,
    actorDepartment,
    comments,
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
