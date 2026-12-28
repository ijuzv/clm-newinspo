import { dateOnlyIso } from '../rfp/rfp-deadline.js';

type RfpOverviewRow = {
  id: string;
  rfpNumber: string | null;
  rfpName: string | null;
  rfpStatus: string | null;
  description: string | null;
  requesterName: string | null;
  maximumBudget: { toString(): string } | null;
  currency: string | null;
  submissionDeadline: Date | null;
  departments: { name: string; code: string } | null;
  rfpAwards: {
    proposalSubmissions: {
      organisations: {
        organisationName: string | null;
        organisationCode: string | null;
      } | null;
    } | null;
  } | null;
};

export type FormDetailRfpOverview = {
  rfpSubmissionId: string;
  rfpNumber: string | null;
  rfpName: string | null;
  status: string | null;
  description: string | null;
  requesterName: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  maximumBudget: string | null;
  currency: string | null;
  submissionDeadline: string | null;
  awardedVendorName: string | null;
  awardedVendorCode: string | null;
};

export function mapRfpOverviewForContract(
  row: RfpOverviewRow,
): FormDetailRfpOverview {
  const vendor = row.rfpAwards?.proposalSubmissions?.organisations;

  return {
    rfpSubmissionId: row.id,
    rfpNumber: row.rfpNumber,
    rfpName: row.rfpName,
    status: row.rfpStatus,
    description: row.description,
    requesterName: row.requesterName,
    departmentName: row.departments?.name ?? null,
    departmentCode: row.departments?.code ?? null,
    maximumBudget:
      row.maximumBudget == null ? null : row.maximumBudget.toString(),
    currency: row.currency,
    submissionDeadline: row.submissionDeadline
      ? dateOnlyIso(row.submissionDeadline)
      : null,
    awardedVendorName: vendor?.organisationName ?? null,
    awardedVendorCode: vendor?.organisationCode ?? null,
  };
}
