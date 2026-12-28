import { Prisma, type PrismaService } from '@clm/client-database';
import {
  mapActivityHistoryRow,
  type FormDetailActivityItem,
} from './mappers/activity-history.mapper.js';

/**
 * Consolidated timeline from DB (V29): form submission history + approval/subset audit.
 * Requires Flyway V28/V29 (`forms.get_submission_activity_history`).
 */
export async function loadSubmissionActivityHistory(
  db: PrismaService,
  submissionId: string,
): Promise<FormDetailActivityItem[]> {
  const rows = await db.$queryRaw<Record<string, unknown>[]>(
    Prisma.sql`
      SELECT * FROM forms.get_submission_activity_history(${submissionId}::uuid)
    `,
  );
  return rows.map((row) => mapActivityHistoryRow(row));
}
