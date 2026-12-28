import type { ComponentType, SVGProps } from 'react';
import {
  BanknotesIcon,
  CheckBadgeIcon,
  ClipboardDocumentCheckIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type {
  FormSubmissionActivityItem,
  FormSubmissionWorkflowPreview,
} from '../types.js';

type HeroIcon = ComponentType<SVGProps<SVGSVGElement>>;

const STEP_ICONS: HeroIcon[] = [
  DocumentTextIcon,
  ShieldCheckIcon,
  BanknotesIcon,
  CheckBadgeIcon,
  PencilSquareIcon,
  ClipboardDocumentCheckIcon,
];

export type WorkflowBadgeTone = 'completed' | 'current' | 'pending' | 'rejected';

export type WorkflowStepVisual = {
  icon: HeroIcon;
  tone: WorkflowBadgeTone;
  badgeKey: string;
  filledNode: string;
  badgeClass: string;
  connectorComplete: boolean;
};

export type WorkflowStepTooltipData = {
  title: string;
  /** Human-readable approver type (parsed from API snake_case). */
  approverType?: string;
  roleName?: string;
  actorName?: string;
  at?: string;
};

/** Map persisted/metadata approverType codes → short badge labels. */
const APPROVER_TYPE_BADGE_LABELS: Record<string, string> = {
  role_based: 'Role based',
  department_based: 'Department based',
  reporting_manager: 'Reporting manager',
  role: 'Role',
  department_role: 'Role in department',
  specific_user: 'Specific user',
  group: 'Approval group',
  manager_hierarchy: 'Reporting manager',
  dynamic_user_field: 'User from form',
  dynamic_department_field: 'Form department',
};

/** Parse `approverType` (snake_case / known codes) into a display label. */
export function formatApproverType(
  raw: string | null | undefined,
): string | undefined {
  const key = raw?.trim().toLowerCase();
  if (!key) return undefined;
  if (APPROVER_TYPE_BADGE_LABELS[key]) return APPROVER_TYPE_BADGE_LABELS[key];
  return key
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function workflowLevelIcon(index: number): HeroIcon {
  return STEP_ICONS[index % STEP_ICONS.length]!;
}

export function resolveWorkflowStepVisual(
  status: string,
  isCurrent: boolean,
  index: number,
): WorkflowStepVisual {
  const icon = workflowLevelIcon(index);
  const normalized = status.toLowerCase();

  if (
    normalized === SUBMISSION_APPROVAL_STATUS.REJECT ||
    normalized === 'reject'
  ) {
    return {
      icon,
      tone: 'rejected',
      badgeKey: 'workflowBadgeRejected',
      filledNode: 'bg-red-600 text-white shadow-sm shadow-red-600/25',
      badgeClass: 'bg-red-600 text-white',
      connectorComplete: false,
    };
  }

  if (normalized === SUBMISSION_APPROVAL_STATUS.APPROVED) {
    return {
      icon,
      tone: 'completed',
      badgeKey: 'workflowBadgeCompleted',
      filledNode: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25',
      badgeClass: 'bg-emerald-600 text-white',
      connectorComplete: true,
    };
  }

  if (isCurrent || normalized === SUBMISSION_APPROVAL_STATUS.PENDING) {
    return {
      icon,
      tone: 'current',
      badgeKey: isCurrent ? 'workflowBadgeInProgress' : 'workflowBadgePending',
      filledNode: isCurrent
        ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/25 ring-4 ring-sky-100'
        : 'bg-brand-border text-brand-ink/70',
      badgeClass: isCurrent
        ? 'bg-sky-600 text-white'
        : 'bg-brand-border text-white',
      connectorComplete: false,
    };
  }

  return {
    icon,
    tone: 'pending',
    badgeKey: 'workflowBadgeWaiting',
    filledNode: 'bg-brand-border text-brand-muted',
    badgeClass: 'bg-brand-border text-white',
    connectorComplete: false,
  };
}

/** Best-effort join of activity rows to a workflow level (role name / order hints). */
export function tooltipForLevel(
  level: FormSubmissionWorkflowPreview['levels'][number],
  activity: FormSubmissionActivityItem[],
): WorkflowStepTooltipData {
  const title = level.roleName?.trim() || `Step ${level.levelOrder}`;
  const role = level.roleName?.trim() || undefined;

  const match = activity.find((item) => {
    if (role && item.actorRole?.trim() === role) return true;
    if (role && item.label.toLowerCase().includes(role.toLowerCase())) {
      return true;
    }
    return false;
  });

  return {
    title,
    approverType: formatApproverType(level.approverType),
    roleName: role,
    actorName: match?.actorName?.trim() || undefined,
    at: match?.at || undefined,
  };
}
