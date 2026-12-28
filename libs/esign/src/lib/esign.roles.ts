import type { SigningRole } from './esign.types.js';

const ROLE_LABEL: Record<SigningRole, string> = {
  approver: 'Approver',
  witness: 'Witness',
  primary: 'Primary',
  secondary: 'Secondary',
};

export function roleLabelForSigningRole(role: SigningRole): string {
  return ROLE_LABEL[role];
}

const SUBMITTER_ROLE_ALIASES: Record<string, SigningRole> = {
  approver: 'approver',
  witness: 'witness',
  primary: 'primary',
  secondary: 'secondary',
};

export function roleFromSubmitterLabel(
  label: string | undefined | null,
): SigningRole | null {
  if (!label) return null;
  const normalized = label.trim().toLowerCase();
  const byKey = SUBMITTER_ROLE_ALIASES[normalized];
  if (byKey) return byKey;
  for (const role of Object.keys(ROLE_LABEL) as SigningRole[]) {
    const display = ROLE_LABEL[role];
    if (label === display || label.toLowerCase() === display.toLowerCase()) {
      return role;
    }
  }
  return null;
}

export function clientUserIdForSigner(input: {
  workflowRunId: string;
  block: string;
  levelKey?: string | null;
  role: SigningRole;
}): string {
  const blockKey =
    input.block === 'level' ? (input.levelKey ?? 'level') : 'final';
  return `${input.workflowRunId}:${input.block}:${blockKey}:${input.role}`;
}

export function roleFromClientUserId(
  clientUserId: string | undefined | null,
): SigningRole | null {
  if (!clientUserId) return null;
  const parts = clientUserId.split(':');
  const role = parts[parts.length - 1];
  return roleFromSubmitterLabel(role);
}
