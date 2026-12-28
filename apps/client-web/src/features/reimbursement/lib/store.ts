import { useSyncExternalStore } from 'react';
import { sumExpenseAmounts } from './format.js';
import type {
  ExpenseItem,
  Reimbursement,
  ReimbursementDocument,
  ReimbursementFormValues,
  ReimbursementStatus,
  WorkflowStep,
} from './types.js';
import { buildWorkflowSteps } from './workflows.js';

type Listener = () => void;

let rows = seedReimbursements();
let seq = 20;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return rows;
}

export function useReimbursements(): Reimbursement[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useReimbursement(id: string): Reimbursement | undefined {
  const all = useReimbursements();
  return all.find((r) => r.id === id);
}

function nowIso() {
  return new Date().toISOString();
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function nextRequestNumber() {
  const year = new Date().getFullYear();
  const n = String(seq++).padStart(3, '0');
  return `REQ-${year}-${n}`;
}

function uid(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function toExpenseItems(
  values: ReimbursementFormValues['expenseItems'],
): ExpenseItem[] {
  return values.map((item) => ({
    id: item.id || uid('exp'),
    date: item.date,
    category: item.category.trim(),
    description: item.description.trim(),
    amount: Number(item.amount),
  }));
}

function activity(
  message: string,
  actor: string,
  at = nowIso(),
): Reimbursement['activity'][number] {
  return { id: uid('act'), at, message, actor };
}

function formToPartial(values: ReimbursementFormValues) {
  const expenseItems = toExpenseItems(values.expenseItems);
  return {
    type: values.type as Reimbursement['type'],
    requestorId: values.requestorId,
    requestorName: values.requestorName.trim(),
    department: values.department,
    expenseDate: values.expenseDate,
    description: values.description.trim(),
    amount: sumExpenseAmounts(expenseItems),
    currency: values.currency as Reimbursement['currency'],
    paymentMethod: values.paymentMethod as Reimbursement['paymentMethod'],
    businessPurpose: values.businessPurpose.trim(),
    expenseItems,
    documents: values.documents,
  };
}

export function saveDraft(values: ReimbursementFormValues): Reimbursement {
  const createdAt = nowIso();
  const row: Reimbursement = {
    id: uid('rmb'),
    requestNumber: nextRequestNumber(),
    ...formToPartial(values),
    status: 'DRAFT',
    workflowSteps: [],
    currentStepIndex: -1,
    rejectionReason: null,
    referBackReason: null,
    activity: [activity('Draft saved', values.requestorName.trim(), createdAt)],
    submittedAt: null,
    createdAt,
    updatedAt: createdAt,
  };
  rows = [row, ...rows];
  emit();
  return row;
}

export function updateDraft(
  id: string,
  values: ReimbursementFormValues,
): Reimbursement | undefined {
  const idx = rows.findIndex((r) => r.id === id);
  if (idx < 0) return undefined;
  const prev = rows[idx]!;
  if (prev.status !== 'DRAFT' && prev.status !== 'REFER_BACK') return undefined;
  const updatedAt = nowIso();
  const next: Reimbursement = {
    ...prev,
    ...formToPartial(values),
    updatedAt,
    activity: [
      activity('Details updated', values.requestorName.trim(), updatedAt),
      ...prev.activity,
    ],
  };
  rows = rows.map((r, i) => (i === idx ? next : r));
  emit();
  return next;
}

export function submitReimbursement(
  values: ReimbursementFormValues,
  existingId?: string,
): Reimbursement {
  const updatedAt = nowIso();
  const partial = formToPartial(values);
  const steps = buildWorkflowSteps(partial.type);

  if (existingId) {
    const idx = rows.findIndex((r) => r.id === existingId);
    if (idx >= 0) {
      const prev = rows[idx]!;
      const next: Reimbursement = {
        ...prev,
        ...partial,
        status: 'UNDER_REVIEW',
        workflowSteps: steps,
        currentStepIndex: 0,
        rejectionReason: null,
        referBackReason: null,
        submittedAt: updatedAt,
        updatedAt,
        activity: [
          activity(
            prev.status === 'REFER_BACK'
              ? 'Resubmitted for approval'
              : 'Submitted reimbursement',
            partial.requestorName,
            updatedAt,
          ),
          ...prev.activity,
        ],
      };
      rows = rows.map((r, i) => (i === idx ? next : r));
      emit();
      return next;
    }
  }

  const createdAt = updatedAt;
  const row: Reimbursement = {
    id: uid('rmb'),
    requestNumber: nextRequestNumber(),
    ...partial,
    status: 'UNDER_REVIEW',
    workflowSteps: steps,
    currentStepIndex: 0,
    rejectionReason: null,
    referBackReason: null,
    activity: [
      activity('Submitted reimbursement', partial.requestorName, createdAt),
    ],
    submittedAt: createdAt,
    createdAt,
    updatedAt: createdAt,
  };
  rows = [row, ...rows];
  emit();
  return row;
}

export function approveStep(
  id: string,
  comment?: string,
): Reimbursement | undefined {
  const idx = rows.findIndex((r) => r.id === id);
  if (idx < 0) return undefined;
  const prev = rows[idx]!;
  if (
    prev.status !== 'UNDER_REVIEW' &&
    prev.status !== 'SUBMITTED'
  ) {
    return undefined;
  }
  const stepIdx = prev.currentStepIndex;
  if (stepIdx < 0 || stepIdx >= prev.workflowSteps.length) return undefined;

  const updatedAt = nowIso();
  const steps = prev.workflowSteps.map((s, i) => {
    if (i !== stepIdx) return s;
    return {
      ...s,
      status: 'COMPLETED' as const,
      completedAt: updatedAt,
      comment: comment?.trim() || null,
    };
  });

  const isLast = stepIdx >= steps.length - 1;
  let status: ReimbursementStatus = 'UNDER_REVIEW';
  let currentStepIndex = stepIdx;
  const acts = [
    activity(
      `${steps[stepIdx]!.name} approved`,
      steps[stepIdx]!.approverName,
      updatedAt,
    ),
  ];

  if (isLast) {
    status = 'APPROVED';
    currentStepIndex = stepIdx;
    acts.unshift(
      activity('Reimbursement fully approved', 'System', updatedAt),
    );
  } else {
    currentStepIndex = stepIdx + 1;
    steps[currentStepIndex] = {
      ...steps[currentStepIndex]!,
      status: 'CURRENT',
    };
    acts.unshift(
      activity(
        `Moved to ${steps[currentStepIndex]!.name}`,
        'System',
        updatedAt,
      ),
    );
  }

  const next: Reimbursement = {
    ...prev,
    status,
    workflowSteps: steps,
    currentStepIndex,
    updatedAt,
    activity: [...acts, ...prev.activity],
  };
  rows = rows.map((r, i) => (i === idx ? next : r));
  emit();
  return next;
}

export function rejectReimbursement(
  id: string,
  reason: string,
): Reimbursement | undefined {
  const idx = rows.findIndex((r) => r.id === id);
  if (idx < 0) return undefined;
  const prev = rows[idx]!;
  if (prev.status !== 'UNDER_REVIEW' && prev.status !== 'SUBMITTED') {
    return undefined;
  }
  const stepIdx = prev.currentStepIndex;
  const updatedAt = nowIso();
  const steps = prev.workflowSteps.map((s, i) => {
    if (i !== stepIdx) return s;
    return {
      ...s,
      status: 'REJECTED' as const,
      completedAt: updatedAt,
      comment: reason.trim(),
    };
  });
  const actor =
    stepIdx >= 0 ? steps[stepIdx]?.approverName ?? 'Approver' : 'Approver';
  const next: Reimbursement = {
    ...prev,
    status: 'REJECTED',
    workflowSteps: steps,
    rejectionReason: reason.trim(),
    updatedAt,
    activity: [
      activity(`Rejected: ${reason.trim()}`, actor, updatedAt),
      ...prev.activity,
    ],
  };
  rows = rows.map((r, i) => (i === idx ? next : r));
  emit();
  return next;
}

export function referBackReimbursement(
  id: string,
  reason: string,
): Reimbursement | undefined {
  const idx = rows.findIndex((r) => r.id === id);
  if (idx < 0) return undefined;
  const prev = rows[idx]!;
  if (prev.status !== 'UNDER_REVIEW' && prev.status !== 'SUBMITTED') {
    return undefined;
  }
  const stepIdx = prev.currentStepIndex;
  const updatedAt = nowIso();
  const actor =
    stepIdx >= 0
      ? prev.workflowSteps[stepIdx]?.approverName ?? 'Approver'
      : 'Approver';
  const next: Reimbursement = {
    ...prev,
    status: 'REFER_BACK',
    referBackReason: reason.trim(),
    updatedAt,
    activity: [
      activity(`Referred back: ${reason.trim()}`, actor, updatedAt),
      ...prev.activity,
    ],
  };
  rows = rows.map((r, i) => (i === idx ? next : r));
  emit();
  return next;
}

function docs(
  items: { name: string; type: string; sizeBytes: number; uploadedAt: string }[],
): ReimbursementDocument[] {
  return items.map((d) => ({ ...d, id: uid('doc') }));
}

function stepsFrom(
  type: Reimbursement['type'],
  progress: 'manager_done' | 'finance_current' | 'all_done' | 'manager_current' | 'dept_current',
): { workflowSteps: WorkflowStep[]; currentStepIndex: number } {
  const built = buildWorkflowSteps(type);
  if (progress === 'manager_current') {
    return { workflowSteps: built, currentStepIndex: 0 };
  }
  if (progress === 'manager_done' || progress === 'finance_current') {
    built[0] = {
      ...built[0]!,
      status: 'COMPLETED',
      completedAt: '2026-09-10T10:00:00.000Z',
      comment: 'Looks good',
    };
    if (built[1]) {
      built[1] = { ...built[1], status: 'CURRENT' };
    }
    return { workflowSteps: built, currentStepIndex: 1 };
  }
  if (progress === 'dept_current') {
    built[0] = {
      ...built[0]!,
      status: 'COMPLETED',
      completedAt: '2026-09-08T09:00:00.000Z',
    };
    if (built[1]) built[1] = { ...built[1], status: 'CURRENT' };
    return { workflowSteps: built, currentStepIndex: 1 };
  }
  // all_done
  return {
    workflowSteps: built.map((s, i) => ({
      ...s,
      status: 'COMPLETED' as const,
      completedAt: `2026-09-${10 + i}T12:00:00.000Z`,
      comment: i === 0 ? 'Approved' : 'Payment scheduled',
    })),
    currentStepIndex: built.length - 1,
  };
}

function seedReimbursements(): Reimbursement[] {
  const travelProgress = stepsFrom('TRAVEL', 'finance_current');
  const trainingProgress = stepsFrom('TRAINING_CERTIFICATION', 'dept_current');
  const approvedProgress = stepsFrom('MEALS', 'all_done');
  const pendingManager = stepsFrom('ACCOMMODATION', 'manager_current');

  return [
    {
      id: 'rmb_001',
      requestNumber: 'REQ-2026-001',
      type: 'TRAVEL',
      requestorId: 'usr_john',
      requestorName: 'John Smith',
      department: 'Sales',
      expenseDate: '2026-09-05',
      description: 'Client visit to Mumbai — flights and local travel.',
      amount: 850,
      currency: 'USD',
      paymentMethod: 'BANK_TRANSFER',
      businessPurpose: 'Q3 enterprise account review',
      status: 'UNDER_REVIEW',
      expenseItems: [
        {
          id: 'exp_1',
          date: '2026-09-05',
          category: 'Flight',
          description: 'Round-trip BOM',
          amount: 450,
        },
        {
          id: 'exp_2',
          date: '2026-09-05',
          category: 'Hotel',
          description: '2 nights downtown',
          amount: 300,
        },
        {
          id: 'exp_3',
          date: '2026-09-06',
          category: 'Meals',
          description: 'Client dinner',
          amount: 100,
        },
      ],
      documents: docs([
        {
          name: 'Flight_Receipt.pdf',
          type: 'application/pdf',
          sizeBytes: 220_000,
          uploadedAt: '2026-09-08',
        },
        {
          name: 'Hotel_Receipt.pdf',
          type: 'application/pdf',
          sizeBytes: 180_000,
          uploadedAt: '2026-09-08',
        },
        {
          name: 'Meal_Receipt.pdf',
          type: 'application/pdf',
          sizeBytes: 95_000,
          uploadedAt: '2026-09-08',
        },
      ]),
      ...travelProgress,
      rejectionReason: null,
      referBackReason: null,
      activity: [
        {
          id: 'act_t3',
          at: '2026-09-10T10:05:00.000Z',
          message: 'Moved to Finance Approval',
          actor: 'System',
        },
        {
          id: 'act_t2',
          at: '2026-09-10T10:00:00.000Z',
          message: 'Manager Approval approved',
          actor: 'Sarah Manager',
        },
        {
          id: 'act_t1',
          at: '2026-09-08T08:00:00.000Z',
          message: 'Submitted reimbursement',
          actor: 'John Smith',
        },
      ],
      submittedAt: '2026-09-08T08:00:00.000Z',
      createdAt: '2026-09-08T08:00:00.000Z',
      updatedAt: '2026-09-10T10:05:00.000Z',
    },
    {
      id: 'rmb_002',
      requestNumber: 'REQ-2026-002',
      type: 'TRAINING_CERTIFICATION',
      requestorId: 'usr_priya',
      requestorName: 'Priya Sharma',
      department: 'Engineering',
      expenseDate: '2026-08-20',
      description: 'AWS Solutions Architect certification exam and course.',
      amount: 42_000,
      currency: 'INR',
      paymentMethod: 'CARD',
      businessPurpose: 'Cloud competency roadmap',
      status: 'UNDER_REVIEW',
      expenseItems: [
        {
          id: 'exp_4',
          date: '2026-08-15',
          category: 'Course',
          description: 'Online prep course',
          amount: 18_000,
        },
        {
          id: 'exp_5',
          date: '2026-08-20',
          category: 'Exam',
          description: 'Certification exam fee',
          amount: 24_000,
        },
      ],
      documents: docs([
        {
          name: 'Exam_Invoice.pdf',
          type: 'application/pdf',
          sizeBytes: 140_000,
          uploadedAt: '2026-08-22',
        },
      ]),
      ...trainingProgress,
      rejectionReason: null,
      referBackReason: null,
      activity: [
        {
          id: 'act_tr2',
          at: '2026-09-08T09:00:00.000Z',
          message: 'Manager Approval approved',
          actor: 'Sarah Manager',
        },
        {
          id: 'act_tr1',
          at: '2026-08-22T07:30:00.000Z',
          message: 'Submitted reimbursement',
          actor: 'Priya Sharma',
        },
      ],
      submittedAt: '2026-08-22T07:30:00.000Z',
      createdAt: '2026-08-22T07:30:00.000Z',
      updatedAt: '2026-09-08T09:00:00.000Z',
    },
    {
      id: 'rmb_003',
      requestNumber: 'REQ-2026-003',
      type: 'MEALS',
      requestorId: 'usr_aisha',
      requestorName: 'Aisha Khan',
      department: 'HR',
      expenseDate: '2026-07-12',
      description: 'Team offsite catering.',
      amount: 12_500,
      currency: 'INR',
      paymentMethod: 'BANK_TRANSFER',
      businessPurpose: 'Quarterly team building',
      status: 'APPROVED',
      expenseItems: [
        {
          id: 'exp_6',
          date: '2026-07-12',
          category: 'Catering',
          description: 'Lunch for 25',
          amount: 12_500,
        },
      ],
      documents: docs([
        {
          name: 'Catering_Invoice.pdf',
          type: 'application/pdf',
          sizeBytes: 110_000,
          uploadedAt: '2026-07-13',
        },
      ]),
      ...approvedProgress,
      rejectionReason: null,
      referBackReason: null,
      activity: [
        {
          id: 'act_m3',
          at: '2026-07-15T12:00:00.000Z',
          message: 'Reimbursement fully approved',
          actor: 'System',
        },
        {
          id: 'act_m2',
          at: '2026-07-14T11:00:00.000Z',
          message: 'Finance Approval approved',
          actor: 'Alex Finance',
        },
        {
          id: 'act_m1',
          at: '2026-07-13T09:00:00.000Z',
          message: 'Submitted reimbursement',
          actor: 'Aisha Khan',
        },
      ],
      submittedAt: '2026-07-13T09:00:00.000Z',
      createdAt: '2026-07-13T09:00:00.000Z',
      updatedAt: '2026-07-15T12:00:00.000Z',
    },
    {
      id: 'rmb_004',
      requestNumber: 'REQ-2026-004',
      type: 'TRANSPORTATION',
      requestorId: 'usr_david',
      requestorName: 'David Lee',
      department: 'Operations',
      expenseDate: '2026-09-01',
      description: 'Airport transfers for vendor visit.',
      amount: 3_200,
      currency: 'INR',
      paymentMethod: 'CASH',
      businessPurpose: 'Vendor onboarding',
      status: 'REJECTED',
      expenseItems: [
        {
          id: 'exp_7',
          date: '2026-09-01',
          category: 'Taxi',
          description: 'Airport to office',
          amount: 3_200,
        },
      ],
      documents: [],
      workflowSteps: buildWorkflowSteps('TRANSPORTATION').map((s, i) =>
        i === 0
          ? {
              ...s,
              status: 'REJECTED' as const,
              completedAt: '2026-09-03T14:00:00.000Z',
              comment: 'Missing detailed receipts',
            }
          : s,
      ),
      currentStepIndex: 0,
      rejectionReason: 'Missing detailed receipts',
      referBackReason: null,
      activity: [
        {
          id: 'act_x2',
          at: '2026-09-03T14:00:00.000Z',
          message: 'Rejected: Missing detailed receipts',
          actor: 'Sarah Manager',
        },
        {
          id: 'act_x1',
          at: '2026-09-02T08:00:00.000Z',
          message: 'Submitted reimbursement',
          actor: 'David Lee',
        },
      ],
      submittedAt: '2026-09-02T08:00:00.000Z',
      createdAt: '2026-09-02T08:00:00.000Z',
      updatedAt: '2026-09-03T14:00:00.000Z',
    },
    {
      id: 'rmb_005',
      requestNumber: 'REQ-2026-005',
      type: 'ACCOMMODATION',
      requestorId: 'usr_mike',
      requestorName: 'Mike Chen',
      department: 'Finance',
      expenseDate: '2026-09-12',
      description: 'Conference hotel stay — need corrected nights.',
      amount: 18_000,
      currency: 'INR',
      paymentMethod: 'CARD',
      businessPurpose: 'Industry conference',
      status: 'REFER_BACK',
      expenseItems: [
        {
          id: 'exp_8',
          date: '2026-09-12',
          category: 'Hotel',
          description: '3 nights',
          amount: 18_000,
        },
      ],
      documents: docs([
        {
          name: 'Hotel_Bill.pdf',
          type: 'application/pdf',
          sizeBytes: 200_000,
          uploadedAt: '2026-09-14',
        },
      ]),
      workflowSteps: buildWorkflowSteps('ACCOMMODATION'),
      currentStepIndex: 0,
      rejectionReason: null,
      referBackReason: 'Please attach itemized folio showing nightly rates.',
      activity: [
        {
          id: 'act_rb2',
          at: '2026-09-15T11:00:00.000Z',
          message:
            'Referred back: Please attach itemized folio showing nightly rates.',
          actor: 'Sarah Manager',
        },
        {
          id: 'act_rb1',
          at: '2026-09-14T09:00:00.000Z',
          message: 'Submitted reimbursement',
          actor: 'Mike Chen',
        },
      ],
      submittedAt: '2026-09-14T09:00:00.000Z',
      createdAt: '2026-09-14T09:00:00.000Z',
      updatedAt: '2026-09-15T11:00:00.000Z',
    },
    {
      id: 'rmb_006',
      requestNumber: 'REQ-2026-006',
      type: 'OTHER',
      requestorId: 'usr_john',
      requestorName: 'John Smith',
      department: 'Sales',
      expenseDate: todayIso(),
      description: 'Office supplies for field kit — draft.',
      amount: 2_450,
      currency: 'INR',
      paymentMethod: 'PAYROLL',
      businessPurpose: 'Field sales enablement',
      status: 'DRAFT',
      expenseItems: [
        {
          id: 'exp_9',
          date: todayIso(),
          category: 'Supplies',
          description: 'Portable chargers',
          amount: 2_450,
        },
      ],
      documents: [],
      workflowSteps: [],
      currentStepIndex: -1,
      rejectionReason: null,
      referBackReason: null,
      activity: [
        {
          id: 'act_d1',
          at: nowIso(),
          message: 'Draft saved',
          actor: 'John Smith',
        },
      ],
      submittedAt: null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    },
    {
      id: 'rmb_007',
      requestNumber: 'REQ-2026-007',
      type: 'ACCOMMODATION',
      requestorId: 'usr_priya',
      requestorName: 'Priya Sharma',
      department: 'Engineering',
      expenseDate: '2026-09-16',
      description: 'Hackathon hotel block.',
      amount: 9_800,
      currency: 'INR',
      paymentMethod: 'BANK_TRANSFER',
      businessPurpose: 'Internal hackathon',
      status: 'UNDER_REVIEW',
      expenseItems: [
        {
          id: 'exp_10',
          date: '2026-09-16',
          category: 'Hotel',
          description: 'Shared rooms',
          amount: 9_800,
        },
      ],
      documents: docs([
        {
          name: 'Booking_Confirmation.pdf',
          type: 'application/pdf',
          sizeBytes: 160_000,
          uploadedAt: '2026-09-16',
        },
      ]),
      ...pendingManager,
      rejectionReason: null,
      referBackReason: null,
      activity: [
        {
          id: 'act_p1',
          at: '2026-09-16T08:00:00.000Z',
          message: 'Submitted reimbursement',
          actor: 'Priya Sharma',
        },
      ],
      submittedAt: '2026-09-16T08:00:00.000Z',
      createdAt: '2026-09-16T08:00:00.000Z',
      updatedAt: '2026-09-16T08:00:00.000Z',
    },
    {
      id: 'rmb_008',
      requestNumber: 'REQ-2026-008',
      type: 'TRAVEL',
      requestorId: 'usr_david',
      requestorName: 'David Lee',
      department: 'Operations',
      expenseDate: '2026-06-01',
      description: 'Site audit travel — fully settled.',
      amount: 1_200,
      currency: 'USD',
      paymentMethod: 'BANK_TRANSFER',
      businessPurpose: 'Plant audit',
      status: 'APPROVED',
      expenseItems: [
        {
          id: 'exp_11',
          date: '2026-06-01',
          category: 'Flight',
          description: 'Domestic round-trip',
          amount: 900,
        },
        {
          id: 'exp_12',
          date: '2026-06-02',
          category: 'Taxi',
          description: 'Ground transport',
          amount: 300,
        },
      ],
      documents: docs([
        {
          name: 'Travel_Bundle.pdf',
          type: 'application/pdf',
          sizeBytes: 400_000,
          uploadedAt: '2026-06-03',
        },
      ]),
      ...stepsFrom('TRAVEL', 'all_done'),
      rejectionReason: null,
      referBackReason: null,
      activity: [
        {
          id: 'act_a3',
          at: '2026-06-10T12:00:00.000Z',
          message: 'Reimbursement fully approved',
          actor: 'System',
        },
        {
          id: 'act_a1',
          at: '2026-06-03T08:00:00.000Z',
          message: 'Submitted reimbursement',
          actor: 'David Lee',
        },
      ],
      submittedAt: '2026-06-03T08:00:00.000Z',
      createdAt: '2026-06-03T08:00:00.000Z',
      updatedAt: '2026-06-10T12:00:00.000Z',
    },
  ];
}
