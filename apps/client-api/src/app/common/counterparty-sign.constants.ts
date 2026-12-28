/**
 * formSubmissions.counterpartySignType — must match Flyway V14 CHECK ('Online', 'Offline').
 */
export const COUNTERPARTY_SIGN_TYPE = {
  ONLINE: 'Online',
  OFFLINE: 'Offline',
} as const;

export type CounterpartySignType =
  (typeof COUNTERPARTY_SIGN_TYPE)[keyof typeof COUNTERPARTY_SIGN_TYPE];

export function counterpartySignTypeFromSignatureFormat(
  signatureFormat: 'digital' | 'manual' | undefined | null,
): CounterpartySignType | null {
  if (signatureFormat === 'digital') return COUNTERPARTY_SIGN_TYPE.ONLINE;
  if (signatureFormat === 'manual') return COUNTERPARTY_SIGN_TYPE.OFFLINE;
  return null;
}

export function isCounterpartySignTypeOnline(value: string): boolean {
  return value.trim() === COUNTERPARTY_SIGN_TYPE.ONLINE;
}

export function isCounterpartySignTypeOffline(value: string): boolean {
  return value.trim() === COUNTERPARTY_SIGN_TYPE.OFFLINE;
}
