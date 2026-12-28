import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, PrismaService } from '@clm/client-database';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import { RFP_STATUS } from '../rfp/rfp-status.js';
import type { SaveFormSubmissionRequestDto } from './dto/request/save-form-submission.request.dto.js';
import { rfpContractValue } from './rfp-contract-value.js';

type Tx = Prisma.TransactionClient;

export type RfpContractLookup = {
  id: string;
  code: string;
  name: string;
};

export type RfpContractContext = {
  rfpSubmissionId: string;
  rfpNumber: string | null;
  rfpName: string | null;
  department: RfpContractLookup;
  vendor: RfpContractLookup;
  budgetValue: { amount: string; currency: string };
  awardedProposalId: string;
};

export type RfpContractContextResult = RfpContractContext & {
  /** Set when an active draft is already linked — client should open edit. */
  existingContractSubmissionId?: string | null;
};

type DbLike = Pick<PrismaService, 'rfpSubmissions' | 'formSubmission'>;

export async function loadRfpContractContext(
  db: DbLike,
  rfpId: string,
): Promise<RfpContractContext | null> {
  const row = await db.rfpSubmissions.findFirst({
    where: { id: rfpId, isActive: true },
    select: {
      id: true,
      rfpNumber: true,
      rfpName: true,
      rfpStatus: true,
      departments: { select: { id: true, code: true, name: true } },
      rfpAwards: {
        select: {
          proposalSubmissionId: true,
          proposalSubmissions: {
            select: {
              id: true,
              proposalAmount: true,
              currency: true,
              organisations: {
                select: {
                  id: true,
                  organisationCode: true,
                  organisationName: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!row) return null;

  const award = row.rfpAwards;
  const proposal = award?.proposalSubmissions;
  const vendorOrg = proposal?.organisations;
  const department = row.departments;

  if (
    !award ||
    !proposal ||
    !vendorOrg?.organisationCode ||
    !department?.code
  ) {
    return null;
  }

  return {
    rfpSubmissionId: row.id,
    rfpNumber: row.rfpNumber,
    rfpName: row.rfpName,
    department: {
      id: department.id,
      code: department.code,
      name: department.name,
    },
    vendor: {
      id: vendorOrg.id,
      code: vendorOrg.organisationCode,
      name: vendorOrg.organisationName,
    },
    budgetValue: {
      amount: proposal.proposalAmount.toString(),
      currency: proposal.currency?.trim() || 'USD',
    },
    awardedProposalId: proposal.id,
  };
}

export async function assertRfpContractEligible(
  db: DbLike,
  context: RfpContractContext,
  rfpStatus: string | null | undefined,
  options?: { excludeSubmissionId?: string },
): Promise<void> {
  if (rfpStatus !== RFP_STATUS.AWARDED) {
    throw new ConflictException('RFP is not awarded');
  }

  const existing = await db.formSubmission.findFirst({
    where: {
      rfpSubmissionId: context.rfpSubmissionId,
      ...(options?.excludeSubmissionId
        ? { id: { not: options.excludeSubmissionId } }
        : {}),
    },
    select: { id: true, status: true, isActive: true },
  });

  if (!existing) {
    return;
  }

  if (!existing.isActive) {
    throw new ConflictException(
      'A contract submission already exists for this RFP',
    );
  }

  if (
    existing.status === FORM_SUBMISSION_STATUS.DRAFT &&
    !options?.excludeSubmissionId
  ) {
    throw new ConflictException(
      'An RFP contract draft already exists; continue that draft instead of creating a new one',
    );
  }

  throw new ConflictException(
    'A contract submission already exists for this RFP',
  );
}

function forceDtoFromContext(
  dto: SaveFormSubmissionRequestDto,
  context: RfpContractContext,
): void {
  dto.vendorCode = context.vendor.code;
  dto.departmentCode = context.department.code;
  dto.contractValue = rfpContractValue(dto.contractValue, context.budgetValue);
}

/**
 * Validates RFP contract linkage and overwrites dept/vendor/budget currency on the DTO.
 * Returns context when rfpSubmissionId is present; null otherwise.
 */
export async function applyRfpContractRules(
  tx: Tx,
  dto: SaveFormSubmissionRequestDto,
  options: {
    isSubmit: boolean;
    existingRfpSubmissionId?: string | null;
    excludeSubmissionId?: string;
  },
): Promise<RfpContractContext | null> {
  const incoming = dto.rfpSubmissionId?.trim() || null;
  const existing = options.existingRfpSubmissionId?.trim() || null;

  if (!incoming && !existing) {
    return null;
  }

  if (existing && incoming && incoming !== existing) {
    throw new BadRequestException('rfpSubmissionId cannot be changed');
  }

  const rfpId = incoming ?? existing;
  if (!rfpId) return null;

  dto.rfpSubmissionId = rfpId;

  const row = await tx.rfpSubmissions.findFirst({
    where: { id: rfpId, isActive: true },
    select: { rfpStatus: true },
  });
  if (!row) {
    throw new NotFoundException('RFP not found');
  }

  const context = await loadRfpContractContext(tx, rfpId);
  if (!context) {
    throw new ConflictException('RFP is not awarded or award data is incomplete');
  }

  await assertRfpContractEligible(tx, context, row.rfpStatus, {
    excludeSubmissionId: options.excludeSubmissionId,
  });

  if (options.isSubmit && !dto.vendorCode?.trim()) {
    dto.vendorCode = context.vendor.code;
  }

  if (
    options.isSubmit &&
    dto.vendorCode?.trim() &&
    dto.vendorCode.trim() !== context.vendor.code
  ) {
    throw new BadRequestException(
      'vendorCode must match the awarded vendor for this RFP',
    );
  }

  forceDtoFromContext(dto, context);
  return context;
}

export async function getRfpContractContextOrThrow(
  db: DbLike,
  rfpId: string,
): Promise<RfpContractContextResult> {
  const row = await db.rfpSubmissions.findFirst({
    where: { id: rfpId, isActive: true },
    select: { rfpStatus: true },
  });
  if (!row) {
    throw new NotFoundException('RFP not found');
  }

  if (row.rfpStatus !== RFP_STATUS.AWARDED) {
    throw new ConflictException('RFP is not awarded');
  }

  const context = await loadRfpContractContext(db, rfpId);
  if (!context) {
    throw new ConflictException('RFP is not awarded or award data is incomplete');
  }

  const linked = await db.formSubmission.findFirst({
    where: { rfpSubmissionId: rfpId },
    select: { id: true, status: true, isActive: true },
    orderBy: { createdAt: 'desc' },
  });

  if (!linked) {
    return context;
  }

  if (!linked.isActive) {
    throw new ConflictException(
      'A contract submission already exists for this RFP',
    );
  }

  if (linked.status === FORM_SUBMISSION_STATUS.DRAFT) {
    return { ...context, existingContractSubmissionId: linked.id };
  }

  throw new ConflictException(
    'A contract submission already exists for this RFP',
  );
}
