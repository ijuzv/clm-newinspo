/**
 * Pure capacity math — GB ↔ bytes and dashboard DTO shaping.
 * ponytail: binary GiB (1024³) matches common cloud metering; product can switch to 1000³ later.
 */

export const BYTES_PER_GB = 1024n * 1024n * 1024n;

/** Display decimals for used/available GB (10 MB ≈ 0.010). */
const GB_DISPLAY_DECIMALS = 3;
const GB_DISPLAY_FACTOR = 10 ** GB_DISPLAY_DECIMALS;

export type TenantCapacityRow = {
  userSeats: number;
  usedUserSeats: number;
  blobStorageGb: number;
  usedBlobStorageBytes: bigint;
};

/**
 * Profile capacity block.
 * - storage.total/used/available are in **GB** (plan quota is whole GB; used/available to 3 decimals)
 * - users.total/used/available are seat **counts**
 */
export type CapacityDto = {
  storage: {
    total: number;
    used: number;
    available: number;
    documents: number;
    isStorageCapacityHave: boolean;
  };
  users: {
    total: number;
    used: number;
    available: number;
    isUserCanAdd: boolean;
  };
};

export function quotaBytesFromGb(blobStorageGb: number): bigint {
  if (!Number.isFinite(blobStorageGb) || blobStorageGb <= 0) return 0n;
  return BigInt(Math.trunc(blobStorageGb)) * BYTES_PER_GB;
}

/**
 * Bytes → GB for API display (3 decimal places).
 * 10 MB ≈ 0.01 GB; sub-0.0005 GB rounds to 0.
 */
export function bytesToGbDisplay(bytes: bigint): number {
  if (bytes <= 0n) return 0;
  const whole = Number(bytes) / Number(BYTES_PER_GB);
  return Math.round(whole * GB_DISPLAY_FACTOR) / GB_DISPLAY_FACTOR;
}

export function buildCapacityDto(
  tenant: TenantCapacityRow,
  documents: number,
): CapacityDto {
  const totalSeats = Math.max(0, tenant.userSeats);
  const usedSeats = Math.max(0, tenant.usedUserSeats);
  const seatsUnlimited = totalSeats <= 0;
  const availableSeats = seatsUnlimited
    ? 0
    : Math.max(0, totalSeats - usedSeats);

  const quotaBytes = quotaBytesFromGb(tenant.blobStorageGb);
  const usedBytes =
    tenant.usedBlobStorageBytes < 0n ? 0n : tenant.usedBlobStorageBytes;
  const storageUnlimited = quotaBytes <= 0n;
  const availableBytes = storageUnlimited
    ? 0n
    : usedBytes >= quotaBytes
      ? 0n
      : quotaBytes - usedBytes;

  return {
    storage: {
      total: Math.max(0, tenant.blobStorageGb),
      used: bytesToGbDisplay(usedBytes),
      available: storageUnlimited ? 0 : bytesToGbDisplay(availableBytes),
      documents: Math.max(0, documents),
      isStorageCapacityHave: storageUnlimited || usedBytes < quotaBytes,
    },
    users: {
      total: totalSeats,
      used: usedSeats,
      available: availableSeats,
      isUserCanAdd: seatsUnlimited || usedSeats < totalSeats,
    },
  };
}

/** Normalize billable size; throw message for caller to wrap as ApiError. */
export function requireBillableBytes(
  size: number | bigint | null | undefined,
): bigint {
  if (size == null) {
    throw new Error('FILE_SIZE_REQUIRED');
  }
  const n = typeof size === 'bigint' ? size : BigInt(Math.trunc(size));
  if (n <= 0n) {
    throw new Error('FILE_SIZE_REQUIRED');
  }
  return n;
}
