/**
 * @deprecated Prefer `assertAndReserveSeat` from tenant-capacity inside the create/reactivate transaction.
 * Kept as a thin alias so older imports keep working.
 */
export { assertAndReserveSeat as assertInternalSeatAvailable } from '../../tenant-capacity/index.js';
