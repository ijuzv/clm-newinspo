import { useCallback, useSyncExternalStore } from 'react';
import { can as canCheck } from '../permissions/check.js';
import { isAdminRole, isGuestRole, isMonitoringRole } from '../permissions/admin-bypass.js';
import { fetchProfile } from './api.js';
import { shouldSkipProfileFetch } from './profile-load-policy.js';
import type {
  ProfileAssignment,
  ProfileDetails,
  ProfileNavFeature,
  ProfileResponse,
} from './types.js';

type ProfileStatus = 'idle' | 'loading' | 'ready' | 'error';

type ProfileState = {
  status: ProfileStatus;
  profile: ProfileDetails | null;
  assignments: ProfileAssignment[];
  permissions: string[];
  navigation: ProfileNavFeature[];
  error: string | null;
  loadedAt: number;
};

let state: ProfileState = {
  status: 'idle',
  profile: null,
  assignments: [],
  permissions: [],
  navigation: [],
  error: null,
  loadedAt: 0,
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function setState(patch: Partial<ProfileState>) {
  state = { ...state, ...patch };
  emit();
}

export function getProfileState() {
  return state;
}

export async function loadProfile(opts?: { force?: boolean }) {
  if (
    shouldSkipProfileFetch({
      status: state.status,
      loadedAt: state.loadedAt,
      force: opts?.force,
    })
  ) {
    return;
  }
  if (state.navigation.length === 0) {
    setState({ status: 'loading', error: null });
  }
  try {
    const data: ProfileResponse = await fetchProfile();
    setState({
      status: 'ready',
      profile: data.profile,
      assignments: data.assignments,
      permissions: data.permissions,
      navigation: data.navigation,
      error: null,
      loadedAt: Date.now(),
    });
  } catch (err) {
    setState({
      status: 'error',
      error: err instanceof Error ? err.message : 'Failed to load profile',
      loadedAt: Date.now(),
    });
  }
}

export function clearProfile() {
  setState({
    status: 'idle',
    profile: null,
    assignments: [],
    permissions: [],
    navigation: [],
    error: null,
    loadedAt: 0,
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useProfileStore() {
  return useSyncExternalStore(subscribe, getProfileState, getProfileState);
}

export function usePermissions() {
  const { permissions, assignments, navigation } = useProfileStore();
  const isAdmin = isAdminRole(assignments);
  const isMonitoring = isMonitoringRole(assignments);
  const isGuest = isGuestRole(assignments);

  const can = useCallback(
    (code: string) => isAdmin || canCheck(permissions, code),
    [isAdmin, permissions],
  );
  const canAny = useCallback(
    (codes: readonly string[]) =>
      isAdmin || codes.some((c) => canCheck(permissions, c)),
    [isAdmin, permissions],
  );

  return {
    permissions,
    navigation,
    assignments,
    isAdmin,
    isMonitoring,
    isGuest,
    can,
    canAny,
  };
}
