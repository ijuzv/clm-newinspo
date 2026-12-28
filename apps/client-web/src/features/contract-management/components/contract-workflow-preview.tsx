import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ClockIcon,
  DocumentMagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import {
  ContractAiSummaryDrawer,
  ContractWorkflowHistoryDrawer,
} from './contract-workflow-history-drawer.js';
import { ContractWorkflowStepTooltip } from './contract-workflow-step-tooltip.js';
import {
  resolveWorkflowStepVisual,
  tooltipForLevel,
  type WorkflowStepTooltipData,
} from '../lib/workflow-step-meta.js';
import type {
  FormDetailAiSummary,
  FormSubmissionActivityItem,
  FormSubmissionSummary,
  FormSubmissionWorkflowPreview,
} from '../types.js';

type Props = {
  workflow: FormSubmissionWorkflowPreview | null;
  currentLevelOrder?: number | null;
  activity?: FormSubmissionActivityItem[];
  title: string;
  summary: FormSubmissionSummary;
  aiSummary?: FormDetailAiSummary | null;
  isDetailFetching?: boolean;
};

type TipState = {
  id: string;
  data: WorkflowStepTooltipData;
  left: number;
  top: number;
};

export function ContractWorkflowPreview({
  workflow,
  currentLevelOrder,
  activity = [],
  title,
  summary,
  aiSummary,
  isDetailFetching = false,
}: Props): React.ReactElement {
  const { t } = useTranslation();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [tip, setTip] = useState<TipState | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!tip || !tipRef.current) return;
    const el = tipRef.current;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    let left = tip.left;
    let top = tip.top;
    if (left + rect.width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - rect.width - pad);
    }
    if (left < pad) left = pad;
    if (top + rect.height > window.innerHeight - pad) {
      top = Math.max(pad, tip.top - rect.height - 56);
    }
    if (left !== tip.left || top !== tip.top) {
      setTip((current) =>
        current ? { ...current, left, top } : current,
      );
    }
  }, [tip]);

  function showTipFor(
    id: string,
    data: WorkflowStepTooltipData,
    anchor: HTMLElement,
  ) {
    const rect = anchor.getBoundingClientRect();
    setTip({
      id,
      data,
      left: rect.left + rect.width / 2 - 144,
      top: rect.bottom + 8,
    });
  }

  const actionButtons = (
    <div className="flex shrink-0 items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="cursor-pointer gap-1.5 border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-200 dark:hover:bg-violet-950/60"
        onClick={() => setSummaryOpen(true)}
      >
        <DocumentMagnifyingGlassIcon className="h-4 w-4" aria-hidden />
        {t('contracts:aiSummary')}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="cursor-pointer gap-1.5 border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 dark:hover:bg-sky-950/60"
        onClick={() => setHistoryOpen(true)}
      >
        <ClockIcon className="h-4 w-4" aria-hidden />
        {t('contracts:history')}
      </Button>
    </div>
  );

  const drawers = (
    <>
      <ContractWorkflowHistoryDrawer
        open={historyOpen}
        activity={activity}
        onClose={() => setHistoryOpen(false)}
      />
      <ContractAiSummaryDrawer
        open={summaryOpen}
        aiSummary={aiSummary}
        title={title}
        summary={summary}
        isFetching={isDetailFetching}
        onClose={() => setSummaryOpen(false)}
      />
    </>
  );

  if (!workflow?.levels.length) {
    return (
      <Card className="border-dashed border-brand-border shadow-sm">
        <div className="flex items-center justify-between gap-2 px-3 py-3">
          <p className="text-sm text-brand-muted">{t('contracts:noWorkflow')}</p>
          {actionButtons}
        </div>
        {drawers}
      </Card>
    );
  }

  return (
    <>
      <Card className="w-full min-w-0 max-w-full overflow-hidden border-brand-border shadow-md">
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1">
          <h2 className="truncate text-sm font-semibold text-foreground">
            {t('contracts:workflow')}
          </h2>
          {actionButtons}
        </div>
        <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain px-3 pb-4 pt-3 [scrollbar-width:thin]">
          <ol className="mx-auto flex w-max min-w-full items-start justify-center gap-0">
            {workflow.levels.map((level, index) => {
              const isCurrent =
                (currentLevelOrder != null &&
                  level.levelOrder === currentLevelOrder) ||
                (currentLevelOrder == null &&
                  level.status === SUBMISSION_APPROVAL_STATUS.PENDING);
              const visual = resolveWorkflowStepVisual(
                level.status,
                isCurrent,
                index,
              );
              const Icon = visual.icon;
              const isLast = index === workflow.levels.length - 1;
              const tipData = tooltipForLevel(level, activity);

              return (
                <li key={level.id} className="flex shrink-0 items-start">
                  <div
                    className="relative flex w-[7.5rem] cursor-pointer flex-col items-center"
                    onMouseEnter={(e) =>
                      showTipFor(level.id, tipData, e.currentTarget)
                    }
                    onMouseLeave={() => setTip(null)}
                  >
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-full transition-shadow ${visual.filledNode}`}
                    >
                      <Icon className="h-6 w-6" aria-hidden />
                    </div>
                    <p className="mt-2 w-full truncate text-center text-xs font-medium text-foreground">
                      {level.roleName ?? t('contracts:approvers')}
                    </p>
                    <p className="mt-0.5 w-full truncate text-center text-[11px] capitalize text-brand-muted">
                      {t(`contracts:${visual.badgeKey}`)}
                    </p>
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
      {tip
        ? createPortal(
            <div
              ref={tipRef}
              className="pointer-events-none fixed z-[200] bg-clm-surface"
              style={{ left: tip.left, top: tip.top }}
            >
              <ContractWorkflowStepTooltip data={tip.data} />
            </div>,
            document.body,
          )
        : null}
      {drawers}
    </>
  );
}
