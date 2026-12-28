import { Prisma } from '@clm/client-database';
import { ApiError } from '../user-management/common/api-error.js';
import {
  buildCapacityDto,
  requireBillableBytes,
  type CapacityDto,
  type TenantCapacityRow,
} from './capacity.math.js';

/** Prisma client or interactive transaction — both expose $queryRaw + models. */
export type CapacityDb = {
  $queryRaw: Prisma.TransactionClient['$queryRaw'];
  tenant: Prisma.TransactionClient['tenant'];
  fileAttachments: Prisma.TransactionClient['fileAttachments'];
};

type LockedTenant = TenantCapacityRow & { id: string };

async function lockTenant(db: CapacityDb): Promise<LockedTenant | null> {
  const rows = await db.$queryRaw<
    Array<{
      id: string;
      userSeats: number;
      usedUserSeats: number;
      blobStorageGb: number;
      usedBlobStorageBytes: bigint;
    }>
  >`
    SELECT
      id,
      "userSeats",
      "usedUserSeats",
      "blobStorageGb",
      "usedBlobStorageBytes"
    FROM master.tenants
    ORDER BY "createdAt" ASC
    LIMIT 1
    FOR UPDATE
  `;
  return rows[0] ?? null;
}

/**
 * Reserve one internal seat. No-op when userSeats <= 0 (unlimited).
 * Must run inside a transaction that creates the active internal user.
 */
export async function assertAndReserveSeat(db: CapacityDb): Promise<void> {
  const tenant = await lockTenant(db);
  if (!tenant) return;
  if (tenant.userSeats <= 0) return;

  if (tenant.usedUserSeats >= tenant.userSeats) {
    throw new ApiError(
      'VALIDATION_ERROR',
      `User seat limit reached (${tenant.userSeats}).`,
    );
  }

  await db.tenant.update({
    where: { id: tenant.id },
    data: { usedUserSeats: tenant.usedUserSeats + 1 },
  });
}

/** Free one seat when an internal user becomes inactive. */
export async function releaseSeat(db: CapacityDb): Promise<void> {
  const tenant = await lockTenant(db);
  if (!tenant) return;
  if (tenant.usedUserSeats <= 0) return;

  await db.tenant.update({
    where: { id: tenant.id },
    data: { usedUserSeats: tenant.usedUserSeats - 1 },
  });
}

export async function loadCapacityForProfile(
  db: CapacityDb,
): Promise<CapacityDto> {
  const tenant = await db.tenant.findFirst({
    orderBy: { createdAt: 'asc' },
    select: {
      userSeats: true,
      usedUserSeats: true,
      blobStorageGb: true,
      usedBlobStorageBytes: true,
    },
  });

  const documents = await db.fileAttachments.count({
    where: { isActive: true },
  });

  if (!tenant) {
    return buildCapacityDto(
      {
        userSeats: 0,
        usedUserSeats: 0,
        blobStorageGb: 0,
        usedBlobStorageBytes: 0n,
      },
      documents,
    );
  }

  return buildCapacityDto(tenant, documents);
}

export { buildCapacityDto, requireBillableBytes };
export type { CapacityDto, TenantCapacityRow };
