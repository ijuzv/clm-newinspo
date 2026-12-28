import type { Prisma, PrismaService } from '@clm/client-database';

type Db = Prisma.TransactionClient | PrismaService;

export async function ensureOpenProposalSubmission(
  db: Db,
  input: {
    rfpSubmissionId: string;
    vendorId: string;
    actorId: string | null;
  },
): Promise<{ created: boolean; id: string }> {
  const existing = await db.proposalSubmissions.findFirst({
    where: {
      isActive: true,
      rfpSubmissionId: input.rfpSubmissionId,
      vendorId: input.vendorId,
    },
    select: { id: true },
  });
  if (existing) {
    return { created: false, id: existing.id };
  }
  const now = new Date();
  const created = await db.proposalSubmissions.create({
    data: {
      rfpSubmissionId: input.rfpSubmissionId,
      vendorId: input.vendorId,
      status: 'open',
      createdBy: input.actorId ?? undefined,
      updatedBy: input.actorId ?? undefined,
      createdAt: now,
      updatedAt: now,
    },
    select: { id: true },
  });
  return { created: true, id: created.id };
}
