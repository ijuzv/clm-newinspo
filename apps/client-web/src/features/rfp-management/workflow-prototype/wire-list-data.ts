import { MOCK_RFP } from './seed.js';
import { WIRE_EVALUATION_RFP_ID } from './constants.js';

export type WireListRfp = {
  id: string;
  rfpName: string;
  rfpNumber: string;
  department: string;
  category: string;
  deadline: string;
  status: string;
  /** Where the row opens */
  kind: 'workflow' | 'evaluation';
};

function row(
  partial: Omit<WireListRfp, 'kind'> & { kind?: WireListRfp['kind'] },
): WireListRfp {
  return {
    kind: 'workflow',
    ...partial,
  };
}

/** Shared mock rows for workflow + proposals wireframe lists. */
export const WIRE_WORKFLOW_LIST: WireListRfp[] = [
  row({
    id: WIRE_EVALUATION_RFP_ID,
    rfpName: MOCK_RFP.name,
    rfpNumber: MOCK_RFP.reference,
    department: MOCK_RFP.department,
    category: MOCK_RFP.category,
    deadline: MOCK_RFP.submissionDeadline,
    status: 'pending_approval',
  }),
  row({
    id: 'wire-rfp-ops-0002',
    rfpName: 'Office Furniture & Fit-Out Supply',
    rfpNumber: 'RFP-ACNE-0002',
    department: 'Operations',
    category: 'facilities',
    deadline: '12 Sep 2026, 17:00',
    status: 'pending_approval',
  }),
  row({
    id: 'wire-rfp-fin-0003',
    rfpName: 'Managed Payroll & HRIS Platform',
    rfpNumber: 'RFP-ACNE-0003',
    department: 'Finance',
    category: 'professional services',
    deadline: '18 Sep 2026, 12:00',
    status: 'pending_approval',
  }),
  row({
    id: 'wire-rfp-mkt-0004',
    rfpName: 'Brand Campaign Creative Agency',
    rfpNumber: 'RFP-ACNE-0004',
    department: 'Marketing',
    category: 'marketing',
    deadline: '05 Oct 2026, 15:00',
    status: 'pending_approval',
  }),
  row({
    id: 'wire-rfp-sec-0005',
    rfpName: 'Endpoint Security & SOC Monitoring',
    rfpNumber: 'RFP-ACNE-0005',
    department: 'Technology',
    category: 'it security',
    deadline: '28 Aug 2026, 12:00',
    status: 'refer_back',
  }),
];

export const WIRE_EVALUATION_LIST: WireListRfp[] = [
  row({
    id: WIRE_EVALUATION_RFP_ID,
    rfpName: MOCK_RFP.name,
    rfpNumber: MOCK_RFP.reference,
    department: MOCK_RFP.department,
    category: MOCK_RFP.category,
    deadline: MOCK_RFP.submissionDeadline,
    status: 'under_evaluation',
    kind: 'evaluation',
  }),
  row({
    id: 'wire-rfp-log-0011',
    rfpName: 'National Freight & Distribution Services',
    rfpNumber: 'RFP-ACNE-0011',
    department: 'Logistics',
    category: 'logistics',
    deadline: '02 Sep 2026, 12:00',
    status: 'under_evaluation',
    kind: 'evaluation',
  }),
  row({
    id: 'wire-rfp-fac-0012',
    rfpName: 'Facilities Cleaning & Soft Services',
    rfpNumber: 'RFP-ACNE-0012',
    department: 'Operations',
    category: 'facilities',
    deadline: '10 Sep 2026, 17:00',
    status: 'under_evaluation',
    kind: 'evaluation',
  }),
  row({
    id: 'wire-rfp-cloud-0013',
    rfpName: 'Cloud Landing Zone & Managed Services',
    rfpNumber: 'RFP-ACNE-0013',
    department: 'Technology',
    category: 'it services',
    deadline: '22 Sep 2026, 12:00',
    status: 'under_evaluation',
    kind: 'evaluation',
  }),
];
