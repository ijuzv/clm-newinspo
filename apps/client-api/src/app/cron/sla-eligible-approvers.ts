import type { Prisma } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { ROLE_CODES } from '../common/constants.js';
import {
  loadDirectDelegatesForOwners,
  loadSlotOwnerIds,
} from '../delegation/delegation.resolver.js';
import { uniqueEmails } from '../workflow-notifications/resolve-recipient-emails.js';

type Db = {
  userMapping: Prisma.TransactionClient['userMapping'];
  userProfile: Prisma.TransactionClient['userProfile'];
  delegateUserMapping: Prisma.TransactionClient['delegateUserMapping'];
  submissionApprovalsSubset: Prisma.TransactionClient['submissionApprovalsSubset'];
  formSubmission: Prisma.TransactionClient['formSubmission'];
  role: Prisma.TransactionClient['role'];
};

export type EligibleApprover = {
  profileId: string;
  email: string;
  displayName: string;
  primaryManagerId: string | null;
};

export type ApprovalForEligibility = {
  roleId: string | null;
  departmentId: string | null;
  isReportingManager: boolean;
  submissionId: string;
  workflowLevelId: string;
  groupApprovalResolution: string | null;
  userId: string | null;
};

/** Subset (or anyone parent) users who already approved or started e-sign. */
export async function loadExcludedApproverIds(
  db: Db,
  approval: ApprovalForEligibility,
): Promise<Set<string>> {
  const excluded = new Set<string>();
  const subsetRows = await db.submissionApprovalsSubset.findMany({
    where: {
      submissionId: approval.submissionId,
      workflowLevelId: approval.workflowLevelId,
      isActive: true,
      approvalStatus: {
        in: [
          SUBMISSION_APPROVAL_STATUS.APPROVED,
          SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        ],
      },
    },
    select: { userId: true },
  });
  for (const row of subsetRows) {
    if (row.userId) excluded.add(row.userId);
  }
  return excluded;
}

export async function loadRequestorManagers(
  db: Db,
  submissionId: string,
): Promise<{
  primaryManagerId: string | null;
  secondaryManagerId: string | null;
} | null> {
  const form = await db.formSubmission.findFirst({
    where: { id: submissionId, isActive: true },
    select: {
      createdByProfile: {
        select: { primaryManagerId: true, secondaryManagerId: true },
      },
    },
  });
  const p = form?.createdByProfile;
  if (!p) return null;
  return {
    primaryManagerId: p.primaryManagerId,
    secondaryManagerId: p.secondaryManagerId,
  };
}

/** Eligible approvers for a level (role/dept or RM), optionally excluding acted users. */
export async function loadEligibleApprovers(
  db: Db,
  approval: ApprovalForEligibility,
  options?: { excludeActed?: boolean },
): Promise<EligibleApprover[]> {
  const requestorManagers = await loadRequestorManagers(
    db,
    approval.submissionId,
  );
  const slotOwnerIds = await loadSlotOwnerIds(db, approval, requestorManagers);

  let ids = slotOwnerIds;
  if (options?.excludeActed !== false) {
    const excluded = await loadExcludedApproverIds(db, approval);
    ids = slotOwnerIds.filter((id) => !excluded.has(id));
  }

  if (!ids.length) return [];

  const profiles = await db.userProfile.findMany({
    where: { id: { in: ids }, isActive: true },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      primaryManagerId: true,
    },
  });

  return profiles
    .map((p) => ({
      profileId: p.id,
      email: p.email?.trim() ?? '',
      displayName: `${p.firstName} ${p.lastName}`.trim() || p.email || p.id,
      primaryManagerId: p.primaryManagerId,
    }))
    .filter((p) => p.email.includes('@'));
}

/**
 * Active delegate emails for owner profile ids (SES CC).
 * Only mappings with isActive + always/until window open now (see isMappingDateActive).
 */
export async function loadDelegateCcEmails(
  db: Db,
  ownerProfileIds: string[],
): Promise<string[]> {
  if (!ownerProfileIds.length) return [];
  const delegateByOwner = await loadDirectDelegatesForOwners(
    db,
    ownerProfileIds,
  );
  const delegateIds = [...new Set(delegateByOwner.values())];
  if (!delegateIds.length) return [];

  const profiles = await db.userProfile.findMany({
    where: { id: { in: delegateIds }, isActive: true },
    select: { email: true },
  });
  return uniqueEmails(profiles.map((p) => p.email));
}

/** Active Admin / tenant_admin profile emails (orphan escalate TO). */
export async function loadTenantAdminEmails(db: Db): Promise<
  Array<{ profileId: string; email: string }>
> {
  // Client seed uses code `admin` (name Admin); keep tenant_admin for parity with permission bypass.
  const roles = await db.role.findMany({
    where: {
      code: { in: [ROLE_CODES.ADMIN] },
      isActive: true,
    },
    select: { id: true },
  });
  if (!roles.length) return [];

  const mappings = await db.userMapping.findMany({
    where: { roleId: { in: roles.map((r) => r.id) }, isActive: true },
    select: { userId: true },
    distinct: ['userId'],
  });
  const ids = mappings.map((m) => m.userId);
  if (!ids.length) return [];

  const profiles = await db.userProfile.findMany({
    where: { id: { in: ids }, isActive: true },
    select: { id: true, email: true },
  });

  return profiles
    .map((p) => ({
      profileId: p.id,
      email: p.email?.trim() ?? '',
    }))
    .filter((p) => p.email.includes('@'));
}

/** Group outstanding approvers by primaryManagerId (null = orphan bucket). */
export function groupByPrimaryManager(
  approvers: EligibleApprover[],
): Map<string | null, EligibleApprover[]> {
  const map = new Map<string | null, EligibleApprover[]>();
  for (const a of approvers) {
    const key = a.primaryManagerId;
    const list = map.get(key) ?? [];
    list.push(a);
    map.set(key, list);
  }
  return map;
}
