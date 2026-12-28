import { Prisma, type PrismaService } from '@clm/client-database';
import {
  mapActivityHistoryRow,
  type FormDetailActivityItem,
} from '../../form-detail/mappers/activity-history.mapper.js';

/** Timeline from forms.get_rfp_submission_activity_history (V105). */
export async function loadRfpActivityHistory(
  db: PrismaService,
  rfpSubmissionId: string,
): Promise<FormDetailActivityItem[]> {
  const rows = await db.$queryRaw<Record<string, unknown>[]>(
    Prisma.sql`
      SELECT * FROM forms.get_rfp_submission_activity_history(${rfpSubmissionId}::uuid)
    `,
  );
  return rows.map((row, index) => {
    const item = mapActivityHistoryRow(row);
    return { ...item, id: `${item.id}:${index}` };
  });
}
