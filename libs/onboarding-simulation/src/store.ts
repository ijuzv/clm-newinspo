import { createDefaultSimulationState } from './seed-data.js';
import type {
  OnboardingSimulationState,
  RegistrationRequest,
} from './types.js';

const STORAGE_KEY = 'clm.onboarding.simulation.v1';
const HANDOFF_COOKIE = 'clm_onboarding_handoff';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function clearCookie(name: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; path=/; max-age=0`;
}

function writeHandoffCookie(registration: RegistrationRequest) {
  if (typeof document === 'undefined') return;
  const value = encodeURIComponent(JSON.stringify(registration));
  document.cookie = `${HANDOFF_COOKIE}=${value}; path=/; max-age=600; SameSite=Lax`;
}

export function loadSimulationState(): OnboardingSimulationState {
  if (typeof window === 'undefined') {
    return createDefaultSimulationState();
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSimulationState();
    const parsed = JSON.parse(raw) as OnboardingSimulationState;
    if (parsed.version !== 1) return createDefaultSimulationState();
    return parsed;
  } catch {
    return createDefaultSimulationState();
  }
}

export function saveSimulationState(state: OnboardingSimulationState) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetSimulationState() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}

/** ponytail: localhost cookies are port-agnostic — bridges client :4200 → admin :4201 */
export function consumeHandoffRegistration(): RegistrationRequest | null {
  const raw = readCookie(HANDOFF_COOKIE);
  if (!raw) return null;
  try {
    const registration = JSON.parse(raw) as RegistrationRequest;
    const state = loadSimulationState();
    if (!state.registrations.some((r) => r.id === registration.id)) {
      state.registrations.unshift(registration);
      saveSimulationState(state);
    }
    clearCookie(HANDOFF_COOKIE);
    return registration;
  } catch {
    clearCookie(HANDOFF_COOKIE);
    return null;
  }
}

export function publishHandoffRegistration(registration: RegistrationRequest) {
  writeHandoffCookie(registration);
}
