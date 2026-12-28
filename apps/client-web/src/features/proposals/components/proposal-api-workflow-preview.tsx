import { useState, type ComponentType, type SVGProps } from 'react';
import {
  CheckBadgeIcon,
  ClipboardDocumentCheckIcon,
  ClockIcon,
  PencilSquareIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import type { ProposalWorkflowStep } from '../api/types.js';
import { ProposalEvaluationHistoryDrawer } from '../../rfp-management/components/proposal-evaluation-history-drawer.js';

type VisualStatus =
  | 'completed'
  | 'current'
  | 'pending'
  | 'rejected'
  | 'declined'
  | 'withdrawn';

const NODE: Record<VisualStatus, string> = {
  completed: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25',
  current: 'bg-sky-600 text-white shadow-sm shadow-sky-600/25 ring-4 ring-sky-100',
  pending: 'bg-brand-border text-brand-muted',
  rejected: 'bg-red-600 text-white shadow-sm shadow-red-600/25',
  declined: 'bg-red-600 text-white shadow-sm shadow-red-600/25',
  withdrawn: 'bg-zinc-600 text-white shadow-sm shadow-zinc-600/25',
};

function visualStatus(
  status: ProposalWorkflowStep['status'] | 'declined' | 'withdrawn',
): VisualStatus {
  if (status === 'in_progress') return 'current';
  if (status === 'completed') return 'completed';
  if (status === 'rejected') return 'rejected';
  if (status === 'declined') return 'declined';
  if (status === 'withdrawn') return 'withdrawn';
  return 'pending';
}

function iconForStep(
  step: ProposalWorkflowStep,
): ComponentType<SVGProps<SVGSVGElement>> {
  if (step.kind === 'evaluation') return ClipboardDocumentCheckIcon;
  if (step.kind === 'award') return CheckBadgeIcon;
  return ShieldCheckIcon;
}

type OriginStep = {
  id: string;
  kind: 'origin';
  label: string;
  status: ProposalWorkflowStep['status'] | 'declined' | 'withdrawn';
};

/** Workflow strip matching RFP detail, proposal + eval levels only (no roles). */
export function ProposalApiWorkflowPreview({
  rfpId,
  vendorId,
  steps,
  submitted = true,
  proposalStatus,
}: {
  rfpId?: string | null;
  vendorId?: string | null;
  steps: ProposalWorkflowStep[];
  submitted?: boolean;
  proposalStatus?: string;
}) {
  const { t } = useTranslation();
  const [historyOpen, setHistoryOpen] = useState(false);
  const canOpenHistory = Boolean(rfpId && vendorId);

  const invited: OriginStep = {
    id: 'proposal-invited',
    kind: 'origin',
    label: t('proposals:status.invited', { defaultValue: 'Invited' }),
    status: 'completed',
  };

  const declined = (proposalStatus ?? '').toLowerCase() === 'declined';
  const origin: OriginStep = {
    id: 'proposal-origin',
    kind: 'origin',
    label: t('proposals:status.submitted'),
    status: declined ? 'declined' : submitted ? 'completed' : 'pending',
  };
  // API already trims later levels for withdrawn proposals — render steps as-is.
  const displaySteps: Array<OriginStep | ProposalWorkflowStep> = declined
    ? [invited, origin]
    : [invited, origin, ...steps];

  return (
    <>
      <Card className="w-full min-w-0 max-w-full overflow-hidden border-brand-border shadow-md">
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1">
          <h2 className="truncate text-sm font-semibold text-brand-ink/55">
            {t('rfp:sim.workflow.title')}
          </h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="cursor-pointer gap-1.5 border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 dark:hover:bg-sky-950/60"
            disabled={!canOpenHistory}
            onClick={() => {
              if (canOpenHistory) setHistoryOpen(true);
            }}
          >
            <ClockIcon className="h-4 w-4" aria-hidden />
            {t('rfp:sim.workflow.history')}
          </Button>
        </div>
        <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain px-3 pb-4 pt-3 [scrollbar-width:thin]">
          <ol className="mx-auto flex w-max min-w-full items-start justify-center gap-0">
            {displaySteps.map((step, index) => {
              const Icon =
                step.kind === 'origin'
                  ? PencilSquareIcon
                  : iconForStep(step);
              const status = visualStatus(step.status);
              const isLast = index === displaySteps.length - 1;
              const label =
                step.kind !== 'origin' &&
                step.kind !== 'award' &&
                step.levelOrder != null
                  ? t('proposals:detail.workflowLevel', {
                      level: step.levelOrder,
                      defaultValue: step.label,
                    })
                  : step.label;
              return (
                <li key={step.id} className="flex shrink-0 items-start">
                  <div className="relative flex w-[7.5rem] flex-col items-center">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-full ${NODE[status]}`}
                    >
                      <Icon className="h-6 w-6" aria-hidden />
                    </div>
                    <p className="mt-2 w-full truncate text-center text-xs font-medium text-foreground">
                      {label}
                    </p>
                    <p className="mt-0.5 w-full truncate text-center text-[11px] capitalize text-brand-muted">
                      {status === 'declined'
                        ? t('proposals:status.declined')
                        : status === 'withdrawn'
                          ? t('proposals:status.withdrawn')
                          : t(`rfp:sim.workflow.badge.${status}`)}
                    </p>
                  </div>
                  {!isLast ? (
                    <div
                      className="mt-6 h-0.5 w-8 shrink-0 sm:w-10"
                      aria-hidden
                      style={{
                        backgroundColor:
                          status === 'completed'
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
      {rfpId && vendorId ? (
        <ProposalEvaluationHistoryDrawer
          rfpId={rfpId}
          vendorId={vendorId}
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}
    </>
  );
}
