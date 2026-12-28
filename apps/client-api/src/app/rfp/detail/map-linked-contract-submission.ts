import { dateOnlyIso } from '../rfp-deadline.js';

type LinkedContractRow = {
  id: string;
  formSubmissionsCode: string | null;
  status: string;
  isActive: boolean;
  createdAt: Date;
  contractStartDate: Date | null;
  contractEndDate: Date | null;
  budgetCurrency: string | null;
  budgetValue: { toString(): string } | null;
  requestorName: string | null;
  formTemplate: { title: string };
  vendor: { organisationName: string | null; organisationCode: string | null };
  departments: { name: string; code: string } | null;
  createdByProfile: { firstName: string | null; lastName: string | null } | null;
};

export type RfpLinkedContractSubmission = {
  id: string;
  reference: string;
  title: string;
  status: string;
  isActive: boolean;
  vendorName: string | null;
  vendorCode: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  contractValue: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  createdAt: string;
  createdBy: string | null;
};

function profileName(
  profile: { firstName: string | null; lastName: string | null } | null,
): string | null {
  if (!profile) return null;
  const name = `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim();
  return name || null;
}

export function mapLinkedContractSubmission(
  row: LinkedContractRow,
): RfpLinkedContractSubmission {
  const contractValue =
    row.budgetValue != null
      ? `${row.budgetCurrency ?? ''} ${row.budgetValue}`.trim()
      : null;

  return {
    id: row.id,
    reference: row.formSubmissionsCode?.trim() || row.id,
    title: row.formTemplate.title,
    status: row.status,
    isActive: row.isActive,
    vendorName: row.vendor.organisationName,
    vendorCode: row.vendor.organisationCode,
    departmentName: row.departments?.name ?? null,
    departmentCode: row.departments?.code ?? null,
    contractValue,
    contractStartDate: row.contractStartDate
      ? dateOnlyIso(row.contractStartDate)
      : null,
    contractEndDate: row.contractEndDate
      ? dateOnlyIso(row.contractEndDate)
      : null,
    createdAt: row.createdAt.toISOString(),
    createdBy: row.requestorName?.trim() || profileName(row.createdByProfile),
  };
}
