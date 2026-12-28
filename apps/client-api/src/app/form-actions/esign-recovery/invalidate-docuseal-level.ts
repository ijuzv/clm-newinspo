import type { Prisma } from '@clm/client-database';

type Tx = Prisma.TransactionClient;

/** Drop stale level blocks so late DocuSeal callbacks cannot drive UI state. */
export async function invalidateDocusealLevelKeys(
  tx: Tx,
  input: { workflowRunId: string; levelKeys: string[] },
): Promise<void> {
  const keys = [...new Set(input.levelKeys.filter(Boolean))];
  if (!keys.length) return;

  const row = await tx.contractSignatures.findFirst({
    where: { workflowRunId: input.workflowRunId, isCurrent: true },
    select: { id: true, approvalLevels: true },
  });
  if (!row) return;

  const levels = {
    ...((row.approvalLevels ?? {}) as Record<string, unknown>),
  };
  let changed = false;
  for (const key of keys) {
    if (key in levels) {
      delete levels[key];
      changed = true;
    }
  }
  if (!changed) return;

  await tx.contractSignatures.update({
    where: { id: row.id },
    data: {
      approvalLevels: levels as Prisma.InputJsonValue,
      updatedAt: new Date(),
    },
  });
}
