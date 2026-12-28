import React from 'react';
import {
  ArrowPathIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { formatAppDateTime } from '../../../lib/datetime/format-app-date.js';
import {
  HistoryTimeline,
  HistoryTimelineEmpty,
} from '../../../components/history-timeline.js';
import { ContractSideDrawer } from './contract-side-drawer.js';
import { supportingDocumentNotice } from '../lib/supporting-document-notice.js';
import {
  buildAiPurposeText,
  formatAiFindingText,
} from '../lib/ai-summary-display.js';
import type {
  FormDetailAiSummary,
  FormSubmissionActivityItem,
  FormSubmissionSummary,
} from '../types.js';

type HistoryProps = {
  open: boolean;
  activity: FormSubmissionActivityItem[];
  onClose: () => void;
};

type AiSummaryProps = {
  open: boolean;
  aiSummary?: FormDetailAiSummary | null;
  title: string;
  summary: FormSubmissionSummary;
  isFetching?: boolean;
  onClose: () => void;
};

function capitalizeWords(value: string): string {
  return value
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ContractWorkflowHistoryDrawer({
  open,
  activity,
  onClose,
}: HistoryProps): React.ReactElement {
  const { t } = useTranslation();

  const items = activity.map((item) => {
    const meta: Array<{ label: string; value: string }> = [];
    if (item.actorRole?.trim()) {
      meta.push({
        label: t('contracts:tooltipRole'),
        value: capitalizeWords(item.actorRole),
      });
    }
    if (item.actorDepartment?.trim()) {
      meta.push({
        label: t('contracts:department'),
        value: capitalizeWords(item.actorDepartment),
      });
    }
    if (item.actorName?.trim()) {
      meta.push({
        label: t('contracts:tooltipActor'),
        value: capitalizeWords(item.actorName),
      });
    }
    return {
      id: item.id,
      type: item.type,
      label: item.label || item.type,
      at: item.at,
      atDisplay: formatAppDateTime(item.at),
      meta,
      comments: item.comments,
    };
  });

  return (
    <ContractSideDrawer
      open={open}
      onClose={onClose}
      title={t('contracts:workflowHistory')}
      description={t('contracts:workflowHistoryHint')}
      labelledBy="workflow-history-title"
    >
      {activity.length === 0 ? (
        <HistoryTimelineEmpty message={t('contracts:noActions')} />
      ) : (
        <HistoryTimeline items={items} />
      )}
    </ContractSideDrawer>
  );
}

export function ContractAiSummaryDrawer({
  open,
  aiSummary,
  title,
  summary,
  isFetching = false,
  onClose,
}: AiSummaryProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const showLoader = !aiSummary && isFetching;
  const purposeText = buildAiPurposeText(
    t,
    i18n.resolvedLanguage ?? i18n.language,
    title,
    summary,
  );

  return (
    <ContractSideDrawer
      open={open}
      onClose={onClose}
      title={t('contracts:aiSummary')}
      description={t('contracts:contractSummaryHint')}
      labelledBy="contract-ai-summary-title"
    >
      {showLoader ? (
        <div
          className="clm-card-muted flex min-h-48 flex-col items-center justify-center gap-3 border-dashed px-4 text-center"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <ArrowPathIcon
            className="h-8 w-8 animate-spin text-[var(--clm-brand)]"
            aria-hidden
          />
          <div>
            <p className="text-sm font-medium text-[var(--clm-ink)]">
              {t('contracts:aiSummaryLoading')}
            </p>
            <p className="mt-1 text-xs text-[var(--clm-ink-muted)]">
              {t('contracts:aiSummaryLoadingHint')}
            </p>
          </div>
        </div>
      ) : aiSummary ? (
        <div className="relative space-y-4">
          {isFetching ? (
            <div className="absolute inset-0 z-10 flex items-start justify-center rounded-xl bg-[color-mix(in_srgb,var(--clm-surface)_72%,transparent)] pt-16">
              <ArrowPathIcon
                className="h-6 w-6 animate-spin text-[var(--clm-brand)]"
                aria-hidden
              />
            </div>
          ) : null}
          <section className="clm-card px-3 py-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--clm-ink-muted)]">
              {t('contracts:contractSummaryPurpose')}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--clm-ink)]">
              {purposeText}
            </p>
          </section>
          {aiSummary.findings.length ? (
            <section className="clm-card px-3 py-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--clm-ink-muted)]">
                {t('contracts:contractSummaryRisks')}
              </h3>
              <ul className="mt-2 space-y-2">
                {aiSummary.findings.map((finding) => (
                  <li
                    key={`${finding.code}-${finding.message}`}
                    role="alert"
                    className="flex gap-2 rounded-lg border border-[color-mix(in_srgb,var(--clm-danger)_35%,var(--clm-border))] bg-[color-mix(in_srgb,var(--clm-danger)_10%,var(--clm-surface))] px-2.5 py-2 text-xs leading-relaxed text-[var(--clm-ink)]"
                  >
                    <ExclamationTriangleIcon
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--clm-danger)]"
                      aria-hidden
                    />
                    <span>{formatAiFindingText(t, finding)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {aiSummary.supportingDocuments?.length ? (
            <section className="clm-card px-3 py-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--clm-ink-muted)]">
                {t('contracts:contractSummaryDocuments')}
              </h3>
              <ul className="mt-2 space-y-3">
                {aiSummary.supportingDocuments.map((doc) => {
                  const processingNotice = supportingDocumentNotice(t, doc);
                  return (
                    <li key={doc.fileAttachmentId} className="flex gap-2">
                      <DocumentTextIcon
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--clm-brand)]"
                        aria-hidden
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--clm-ink)]">
                          {doc.fileName}
                        </p>
                        {doc.summary ? (
                          <p className="mt-2 text-sm leading-relaxed text-[var(--clm-ink)]">
                            {doc.summary}
                          </p>
                        ) : null}
                        {processingNotice ? (
                          <p className="mt-2 text-xs leading-relaxed text-[var(--clm-ink-muted)]">
                            {processingNotice}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </ContractSideDrawer>
  );
}
