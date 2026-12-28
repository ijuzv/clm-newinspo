import type { Prisma, PrismaService } from '@clm/client-database';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import { CONTRACT_REPOSITORY_STATUS } from './common/contract-status.js';
import { allocateModuleCode } from '../configurations/configurations.service.js';
import {
  buildParentCopyFromLinked,
  resolveImmediateLifecycle,
  resolveLifecycleFromDates,
  resolveUpcomingFlag,
} from './common/contract-copy.js';

export type PromoteSubmissionResult = {
  id: string;
  created: boolean;
  linkedId?: string;
};

type DbClient = PrismaService | Prisma.TransactionClient;

const submissionSelect = {
  id: true,
  vendorId: true,
  departmentId: true,
  formSubmissionsCode: true,
  budgetCurrency: true,
  budgetValue: true,
  contractStartDate: true,
  contractEndDate: true,
  requestorName: true,
  requestorEmail: true,
  contractName: true,
  parentContractId: true,
  createdBy: true,
  status: true,
  formTemplate: { select: { title: true } },
  createdByProfile: {
    select: { firstName: true, lastName: true, email: true },
  },
} as const;

type LinkedCreateFields = {
  contractDetailId: string;
  contractName: string;
  contractCode: string;
  submissionRefId: string;
  vendorId: string;
  formSubmissionCode: string | null;
  budgetCurrency: string | null;
  budgetValue: Prisma.Decimal | number | null;
  contractStartDate: Date | null;
  contractEndDate: Date | null;
  departmentId: string | null;
  requestorName: string | null;
  requestorEmail: string | null;
  status: string;
  createdBy: string | null;
  updatedBy: string | null;
};

async function insertLinkedAndMaybeCopyParent(
  db: DbClient,
  parentId: string,
  fields: LinkedCreateFields,
  actorId: string | null,
  options?: { supersedeActiveAsAmended?: boolean },
): Promise<{ linkedId: string }> {
  // Amend only: prior live linked version becomes amended history.
  // Renewal must not flip active → amended (that status is for amendments).
  if (options?.supersedeActiveAsAmended) {
    await db.linkedContractDetails.updateMany({
      where: {
        contractDetailId: parentId,
        isActive: true,
        status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
      },
      data: {
        status: CONTRACT_REPOSITORY_STATUS.AMENDED,
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
  }

  // Amend takes effect immediately even if the new start is in the future.
  const upcoming = options?.supersedeActiveAsAmended
    ? false
    : resolveUpcomingFlag(fields.contractStartDate);

  // Renewal that starts today/past: previous live linked becomes expired now.
  // Future-start renewal keeps the live linked until the activate job.
  if (!upcoming && !options?.supersedeActiveAsAmended) {
    await db.linkedContractDetails.updateMany({
      where: {
        contractDetailId: parentId,
        isActive: true,
        status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
      },
      data: {
        status: CONTRACT_REPOSITORY_STATUS.EXPIRED,
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
  }

  const linked = await db.linkedContractDetails.create({
    data: {
      ...fields,
      status: fields.status as never,
      budgetValue: fields.budgetValue as never,
    },
    select: {
      id: true,
      contractName: true,
      contractCode: true,
      submissionRefId: true,
      vendorId: true,
      formSubmissionCode: true,
      budgetCurrency: true,
      budgetValue: true,
      contractStartDate: true,
      contractEndDate: true,
      departmentId: true,
      requestorName: true,
      requestorEmail: true,
    },
  });

  if (!upcoming) {
    await db.contractDetails.update({
      where: { id: parentId },
      data: {
        ...buildParentCopyFromLinked(linked),
        updatedBy: actorId,
      } as Prisma.contractDetailsUncheckedUpdateInput,
    });
  } else {
    await db.contractDetails.update({
      where: { id: parentId },
      data: {
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
  }

  return { linkedId: linked.id };
}

/**
 * Idempotently promote an executed form submission into contracts.contractDetails
 * and/or contracts.linkedContractDetails.
 */
export async function promoteSubmissionToContractRepository(
  db: DbClient,
  input: { submissionId: string; actorId?: string | null },
): Promise<PromoteSubmissionResult | null> {
  const { submissionId, actorId } = input;

  const submission = await db.formSubmission.findFirst({
    where: { id: submissionId, isActive: true },
    select: submissionSelect,
  });
  if (!submission || submission.status !== FORM_SUBMISSION_STATUS.EXECUTED) {
    return null;
  }

  const contractName =
    submission.contractName?.trim() ||
    submission.formTemplate.title.trim();
  const requestorName =
    submission.requestorName?.trim() ||
    (submission.createdByProfile
      ? `${submission.createdByProfile.firstName} ${submission.createdByProfile.lastName}`.trim()
      : null);
  const requestorEmail =
    submission.requestorEmail?.trim() ||
    submission.createdByProfile?.email ||
    null;
  const auditUser = actorId ?? submission.createdBy ?? null;

  // Renewal: parentContractId set on submission
  if (submission.parentContractId) {
    const parent = await db.contractDetails.findFirst({
      where: { id: submission.parentContractId, isActive: true },
      select: { id: true, contractCode: true },
    });
    if (!parent) return null;

    // Idempotent: same submission already linked under this parent (latest)
    const already = await db.linkedContractDetails.findFirst({
      where: {
        contractDetailId: parent.id,
        submissionRefId: submission.id,
        status: {
          in: [
            CONTRACT_REPOSITORY_STATUS.ACTIVE,
            CONTRACT_REPOSITORY_STATUS.UPCOMING,
          ],
        },
        isActive: true,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (already) {
      return { id: parent.id, created: false, linkedId: already.id };
    }

    const { linkedId } = await insertLinkedAndMaybeCopyParent(
      db,
      parent.id,
      {
        contractDetailId: parent.id,
        contractName,
        contractCode: parent.contractCode,
        submissionRefId: submission.id,
        vendorId: submission.vendorId,
        formSubmissionCode: submission.formSubmissionsCode,
        budgetCurrency: submission.budgetCurrency,
        budgetValue: submission.budgetValue,
        contractStartDate: submission.contractStartDate,
        contractEndDate: submission.contractEndDate,
        departmentId: submission.departmentId,
        requestorName,
        requestorEmail,
        status: resolveLifecycleFromDates(
          submission.contractStartDate,
          submission.contractEndDate,
        ),
        createdBy: auditUser,
        updatedBy: auditUser,
      },
      auditUser,
    );

    return { id: parent.id, created: true, linkedId };
  }

  // Existing root for this submission (first entry or amend re-execute)
  const existingRoot = await db.contractDetails.findFirst({
    where: { submissionRefId: submissionId, isActive: true },
    select: {
      id: true,
      contractCode: true,
      status: true,
      contractName: true,
      vendorId: true,
      formSubmissionCode: true,
      budgetCurrency: true,
      budgetValue: true,
      contractStartDate: true,
      contractEndDate: true,
      departmentId: true,
      requestorName: true,
      requestorEmail: true,
    },
  });

  if (existingRoot) {
    const linkedCount = await db.linkedContractDetails.count({
      where: { contractDetailId: existingRoot.id, isActive: true },
    });

    // First-time backfill: root without linked
    if (linkedCount === 0) {
      const linked = await db.linkedContractDetails.create({
        data: {
          contractDetailId: existingRoot.id,
          contractName: existingRoot.contractName,
          contractCode: existingRoot.contractCode,
          submissionRefId: submissionId,
          vendorId: existingRoot.vendorId,
          formSubmissionCode: existingRoot.formSubmissionCode,
          budgetCurrency: existingRoot.budgetCurrency,
          budgetValue: existingRoot.budgetValue,
          contractStartDate: existingRoot.contractStartDate,
          contractEndDate: existingRoot.contractEndDate,
          departmentId: existingRoot.departmentId,
          requestorName: existingRoot.requestorName,
          requestorEmail: existingRoot.requestorEmail,
          status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
          createdBy: auditUser,
          updatedBy: auditUser,
        },
        select: { id: true },
      });
      return { id: existingRoot.id, created: false, linkedId: linked.id };
    }

    // Amend re-execute: supersede the current linked version, create the next
    // active version, and restore the parent snapshot to active.
    if (existingRoot.status === CONTRACT_REPOSITORY_STATUS.AMENDED) {
      const { linkedId } = await insertLinkedAndMaybeCopyParent(
        db,
        existingRoot.id,
        {
          contractDetailId: existingRoot.id,
          contractName,
          contractCode: existingRoot.contractCode,
          submissionRefId: submission.id,
          vendorId: submission.vendorId,
          formSubmissionCode: submission.formSubmissionsCode,
          budgetCurrency: submission.budgetCurrency,
          budgetValue: submission.budgetValue,
          contractStartDate: submission.contractStartDate,
          contractEndDate: submission.contractEndDate,
          departmentId: submission.departmentId,
          requestorName,
          requestorEmail,
          status: resolveImmediateLifecycle(submission.contractEndDate),
          createdBy: auditUser,
          updatedBy: auditUser,
        },
        auditUser,
        { supersedeActiveAsAmended: true },
      );
      return { id: existingRoot.id, created: true, linkedId };
    }

    return { id: existingRoot.id, created: false };
  }

  // Brand-new root + first linked
  const lifecycle = resolveLifecycleFromDates(
    submission.contractStartDate,
    submission.contractEndDate,
  );
  const contractCode = await allocateModuleCode(db, 'contracts');
  const row = await db.contractDetails.create({
    data: {
      contractName,
      contractCode,
      submissionRefId: submission.id,
      vendorId: submission.vendorId,
      formSubmissionCode: submission.formSubmissionsCode,
      budgetCurrency: submission.budgetCurrency,
      budgetValue: submission.budgetValue,
      contractStartDate: submission.contractStartDate,
      contractEndDate: submission.contractEndDate,
      departmentId: submission.departmentId,
      requestorName,
      requestorEmail,
      status: lifecycle,
      parentContractId: null,
      createdBy: auditUser,
      updatedBy: auditUser,
    },
    select: { id: true },
  });

  const linked = await db.linkedContractDetails.create({
    data: {
      contractDetailId: row.id,
      contractName,
      contractCode,
      submissionRefId: submission.id,
      vendorId: submission.vendorId,
      formSubmissionCode: submission.formSubmissionsCode,
      budgetCurrency: submission.budgetCurrency,
      budgetValue: submission.budgetValue,
      contractStartDate: submission.contractStartDate,
      contractEndDate: submission.contractEndDate,
      departmentId: submission.departmentId,
      requestorName,
      requestorEmail,
      status: lifecycle,
      createdBy: auditUser,
      updatedBy: auditUser,
    },
    select: { id: true },
  });

  return { id: row.id, created: true, linkedId: linked.id };
}
