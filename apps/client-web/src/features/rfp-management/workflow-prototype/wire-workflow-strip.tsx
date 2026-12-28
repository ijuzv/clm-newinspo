import type { ReactNode } from 'react';
import { Card } from '../../form-builder/ui/card.js';
import { resolveWorkflowStepVisual } from '../../contract-management/lib/workflow-step-meta.js';
import type { ApprovalStepStatus } from './types.js';

const BADGE_LABEL: Record<string, string> = {
  workflowBadgeCompleted: 'Completed',
  workflowBadgeInProgress: 'In Progress',
  workflowBadgePending: 'Pending',
  workflowBadgeRejected: 'Rejected',
  workflowBadgeWaiting: 'Waiting',
};

export type WireWorkflowLevel = {
  id: string;
  roleName: string;
  status: ApprovalStepStatus;
  /** Optional subtitle under the badge (e.g. 3/4 done) */
  detail?: string;
};

function mapStatus(status: ApprovalStepStatus): string {
  if (status === 'completed' || status === 'force_continued') return 'approved';
  if (status === 'pending' || status === 'waiting_clarification') {
    return 'pending';
  }
  return 'waiting';
}

/** Horizontal workflow strip matching contract Workflow preview visuals. */
export function WireWorkflowStrip({
  title = 'Workflow',
  levels,
  currentId,
  actions,
}: {
  title?: string;
  levels: WireWorkflowLevel[];
  /** Level id treated as current / in progress */
  currentId?: string | null;
  /** Top-right actions (same pattern as contracts workflow History button) */
  actions?: ReactNode;
}) {
  if (!levels.length) return null;

  return (
    <Card className="w-full min-w-0 max-w-full overflow-hidden border-brand-border shadow-md">
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1">
        <h2 className="truncate text-sm font-semibold text-foreground">
          {title}
        </h2>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            {actions}
          </div>
        ) : null}
      </div>
      <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain px-3 pb-4 pt-3 [scrollbar-width:thin]">
        <ol className="mx-auto flex w-max min-w-full items-start justify-center gap-0">
          {levels.map((level, index) => {
            const isCurrent =
              currentId != null
                ? level.id === currentId
                : level.status === 'pending' ||
                  level.status === 'waiting_clarification';
            const visual = resolveWorkflowStepVisual(
              mapStatus(level.status),
              isCurrent,
              index,
            );
            const Icon = visual.icon;
            const isLast = index === levels.length - 1;
            const badge =
              level.status === 'waiting_clarification'
                ? 'Clarification'
                : (BADGE_LABEL[visual.badgeKey] ?? visual.badgeKey);

            return (
              <li key={level.id} className="flex shrink-0 items-start">
                <div className="relative flex w-[8.5rem] flex-col items-center sm:w-[9.5rem]">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full transition-shadow ${visual.filledNode}`}
                  >
                    <Icon className="h-6 w-6" aria-hidden />
                  </div>
                  <p className="mt-2 w-full truncate text-center text-xs font-medium text-foreground">
                    {level.roleName}
                  </p>
                  <p className="mt-0.5 w-full truncate text-center text-[11px] capitalize text-brand-muted">
                    {badge}
                  </p>
                  {level.detail ? (
                    <p className="mt-0.5 line-clamp-3 w-full text-center text-[10px] leading-snug text-brand-ink/45">
                      {level.detail}
                    </p>
                  ) : null}
                </div>
                {!isLast ? (
                  <div
                    className="mt-6 h-0.5 w-8 shrink-0 sm:w-10"
                    aria-hidden
                    style={{
                      backgroundColor: visual.connectorComplete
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
  );
}
