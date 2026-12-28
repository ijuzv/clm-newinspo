import type { ProfileCapacity } from './types.js';

export type UserSeats = {
  canAdd: boolean;
  available: number;
  total: number;
  used: number;
  /** Plan quota is 0 → unlimited seats. */
  isUnlimited: boolean;
};

/** Prefer `isUserCanAdd`; never treat unlimited (`total === 0`) as zero seats. */
export function getUserSeats(
  capacity: ProfileCapacity | null | undefined,
): UserSeats {
  const users = capacity?.users;
  if (!users) {
    return {
      canAdd: true,
      available: 0,
      total: 0,
      used: 0,
      isUnlimited: true,
    };
  }
  const isUnlimited = users.total <= 0;
  return {
    canAdd: users.isUserCanAdd,
    available: users.available,
    total: users.total,
    used: users.used,
    isUnlimited,
  };
}

/** True when a capped plan cannot fit `rowCount` new seats. */
export function importExceedsSeats(
  capacity: ProfileCapacity | null | undefined,
  rowCount: number,
): boolean {
  if (rowCount <= 0) return false;
  const seats = getUserSeats(capacity);
  if (seats.isUnlimited) return false;
  return rowCount > seats.available;
}
