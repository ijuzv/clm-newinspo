import { useProfileStore } from '../../../lib/profile/store.js';
import { getUserSeats } from '../../../lib/profile/capacity.js';

/** Refresh profile capacity from API; returns latest seats snapshot. */
export async function refreshUserSeats() {
  await useProfileStore.getState().load({ force: true });
  return getUserSeats(useProfileStore.getState().capacity);
}
