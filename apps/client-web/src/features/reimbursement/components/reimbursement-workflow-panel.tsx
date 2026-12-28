import { useState, type ComponentType, type SVGProps } from 'react';
import {
  CheckBadgeIcon,
  ClipboardDocumentCheckIcon,
  ClockIcon,
  PencilSquareIcon,
  ShieldCheckIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { RfpSideDrawer } from '../../rfp-management/components/rfp-side-drawer.js';
import { formatDateTime } from '../lib/format.js';
import type {
  ReimbursementActivity,
  ReimbursementStatus,
  ReimbursementType,
  WorkflowStep,
  WorkflowStepStatus,
} from '../lib/types.js';
import { getWorkflowDefinition } from '../lib/workflows.js';

type VisualStatus = 'completed' | 'current' | 'pending' | 'rejected';

const NODE: Record<VisualStatus, string> = {
  completed: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25',
  current:
    'bg-sky-600 text-white shadow-sm shadow-sky-600/25 ring-4 ring-sky-100',
  pending: 'bg-brand-border text-brand-muted',
  rejected: 'bg-red-600 text-white shadow-sm shadow-red-600/25',
};

type DisplayStep = {
  id: string;
  label: string;
  status: VisualStatus;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
};

function visualStatus(status: WorkflowStepStatus): VisualStatus {
  if (status === 'COMPLETED') return 'completed';
  if (status === 'CURRENT') return 'current';
  if (status === 'REJECTED') return 'rejected';
  return 'pending';
}

function iconForRole(role: string) {
  const key = role.toLowerCase();
  if (key.includes('finance')) return ClipboardDocumentCheckIcon;
  if (key.includes('head')) return ShieldCheckIcon;
  if (key.includes('manager')) return UserGroupIcon;
  return ShieldCheckIcon;
}

function badgeKey(status: VisualStatus) {
  if (status === 'completed') return 'COMPLETED';
  if (status === 'current') return 'CURRENT';
  if (status === 'rejected') return 'REJECTED';
  return 'PENDING';
}

export function ReimbursementWorkflowPanel({
  type,
  status,
  steps,
  activity,
  submitted,
}: {
  type: ReimbursementType;
  status: ReimbursementStatus;
  steps: WorkflowStep[];
  activity: ReimbursementActivity[];
  submitted: boolean;
}) {
  const { t } = useTranslation();
  const [historyOpen, setHistoryOpen] = useState(false);

  const approvalSteps: DisplayStep[] =
    steps.length > 0
      ? steps.map((step) => ({
          id: step.id,
          label: step.role,
          status: visualStatus(step.status),
          icon: iconForRole(step.role),
        }))
      : getWorkflowDefinition(type).steps.map((step, index) => ({
          id: `preview_${step.code}_${index}`,
          label: step.role,
          status: 'pending' as const,
          icon: iconForRole(step.role),
        }));

  const displaySteps: DisplayStep[] = [
    {
      id: 'submitted',
      label: t('reimbursement:workflow.submitted'),
      status: submitted ? 'completed' : 'pending',
      icon: PencilSquareIcon,
    },
    ...approvalSteps,
    {
      id: 'completed',
      label: t('reimbursement:workflow.completed'),
      status:
        status === 'APPROVED'
          ? 'completed'
          : status === 'REJECTED'
            ? 'rejected'
            : 'pending',
      icon: CheckBadgeIcon,
    },
  ];

  const ordered = [...activity].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <>
      <Card className="w-full min-w-0 max-w-full overflow-hidden border-brand-border shadow-md">
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1">
          <h2 className="truncate text-sm font-semibold text-brand-ink/55">
            {t('reimbursement:workflow.title')}
          </h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="cursor-pointer gap-1.5 border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 dark:hover:bg-sky-950/60"
            onClick={() => setHistoryOpen(true)}
          >
            <ClockIcon className="h-4 w-4" aria-hidden />
            {t('reimbursement:workflow.history')}
          </Button>
        </div>
        <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain px-3 pb-4 pt-3 [scrollbar-width:thin]">
          <ol className="mx-auto flex w-max min-w-full items-start justify-center gap-0">
            {displaySteps.map((step, index) => {
              const Icon = step.icon;
              const isLast = index === displaySteps.length - 1;
              return (
                <li key={step.id} className="flex shrink-0 items-start">
                  <div className="relative flex w-[7.5rem] flex-col items-center">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-full ${NODE[step.status]}`}
                    >
                      <Icon className="h-6 w-6" aria-hidden />
                    </div>
                    <p className="mt-2 w-full truncate text-center text-xs font-medium text-foreground">
                      {step.label}
                    </p>
                    <p className="mt-0.5 w-full truncate text-center text-[11px] capitalize text-brand-muted">
                      {t(
                        `reimbursement:workflow.stepStatus.${badgeKey(step.status)}`,
                      )}
                    </p>
                  </div>
                  {!isLast ? (
                    <div
                      className="mt-6 h-0.5 w-8 shrink-0 sm:w-10"
                      aria-hidden
                      style={{
                        backgroundColor:
                          step.status === 'completed'
                            ? 'rgb(5 150 105)'
                            : 'rgb(228 228 231)',
                      }}
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      </Card>

      <RfpSideDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={t('reimbursement:workflow.history')}
        size="lg"
      >
        {ordered.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-brand-border bg-clm-surface px-4 text-center">
            <ClockIcon className="h-8 w-8 text-brand-ink/35" aria-hidden />
            <p className="text-sm text-brand-muted">
              {t('reimbursement:activity.empty')}
            </p>
          </div>
        ) : (
          <ol className="relative ms-2 space-y-0 border-s-2 border-sky-200">
            {ordered.map((item, index) => (
              <li key={item.id} className="relative ps-5">
                <span className="absolute -start-[7px] top-3 h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-500 shadow-sm" />
                <article
                  className={`mb-4 rounded-xl border border-brand-border bg-clm-surface px-4 py-3 shadow-sm ${
                    index === ordered.length - 1 ? 'mb-0' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {item.message}
                    </p>
                    <time className="text-[11px] font-medium text-brand-muted">
                      {formatDateTime(item.at)}
                    </time>
                  </div>
                  <p className="mt-1 text-sm text-brand-ink/70">{item.actor}</p>
                </article>
              </li>
            ))}
          </ol>
        )}
      </RfpSideDrawer>
    </>
  );
}
