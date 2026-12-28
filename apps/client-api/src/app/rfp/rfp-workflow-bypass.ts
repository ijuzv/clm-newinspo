import type { Prisma } from '@clm/client-database';
import { PrismaService } from '@clm/client-database';

type Db = Prisma.TransactionClient | PrismaService;

/**
 * Tenant-wide RFP workflow switch (admin.modulePrefixSettings).
 *
 * - module = rfp, isActive, skipWorkflowApprovals = true
 *   → skip workflow (publish, isWorkflowApprovalMapped = false)
 * - module = rfp, isActive, skipWorkflowApprovals = false / null
 *   → run workflow (pending_approval, mapped true)
 * - missing row or isActive = false → run workflow
 */
export const RFP_MODULE_PREFIX = 'rfp';

export function isRfpWorkflowSkipped(
  row: {
    isActive: boolean;
    skipWorkflowApprovals: boolean | null;
  } | null,
): boolean {
  return row?.isActive === true && row.skipWorkflowApprovals === true;
}

export async function shouldBypassRfpWorkflow(db: Db): Promise<boolean> {
  const row = await db.modulePrefixSettings.findFirst({
    where: { module: RFP_MODULE_PREFIX, isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { isActive: true, skipWorkflowApprovals: true },
  });
  return isRfpWorkflowSkipped(row);
}
