import type { ReactElement } from 'react';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { Card } from '../form-builder/ui/card.js';
import { FeatureScrollPageSimple } from '../rfp-management/components/procurement-ui.js';
import { CONTRACT_DETAIL_TAB_TYPES } from '../../lib/common/constants.js';
import { ContractDetailHeader } from '../contract-management/components/contract-detail-header.js';
import { useFormSubmission } from '../contract-management/use-form-submission.js';
import { useRepositoryContract } from './api/queries.js';
import { RepositoryStatusBadge } from './components/repository-status-badge.js';
import { RepositorySubmissionPanels } from './components/repository-submission-panels.js';
import { resolveRepositoryFormSubmissionId } from './lib/resolve-repository-submission-id.js';
import type { ContractRepositoryTabId } from '../../lib/permissions/index.js';

function parseListFrom(value: unknown): ContractRepositoryTabId | undefined {
  return value === 'myContracts' || value === 'teamContracts'
    ? value
    : undefined;
}

/**
 * Linked contract detail — same read-only form + workflow as root repository
 * detail (no contract approval actions). Amended linked rows use the root
 * submission for workflow/details; renewals use their own.
 */
export function LinkedContractDetailPage(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const search = useSearch({ strict: false }) as { from?: string };
  const listFrom = parseListFrom(search.from);
  const parentId = params.submissionId ?? '';
  const linkedId = params.linkedId ?? '';

  const linkedQuery = useRepositoryContract(linkedId);
  const linked = linkedQuery.data;

  const resolvedParentId = parentId || linked?.parentContractId || '';
  const needsRootSubmission =
    Boolean(linked?.isLinked) && linked?.lifecycleStatus === 'amended';
  const parentQuery = useRepositoryContract(
    needsRootSubmission ? resolvedParentId : '',
  );

  const formTabType = CONTRACT_DETAIL_TAB_TYPES.REPOSITORY;
  const submissionId = linked
    ? resolveRepositoryFormSubmissionId({
        lifecycleStatus: linked.lifecycleStatus,
        submissionRefId: linked.submissionRefId,
        isLinked: true,
        rootSubmissionRefId: parentQuery.data?.submissionRefId,
      })
    : '';
  const formQuery = useFormSubmission(submissionId, formTabType);

  function goParent() {
    if (!resolvedParentId) {
      void navigate({
        to: '/contract-repository',
        search: listFrom ? { tabType: listFrom } : {},
      });
      return;
    }
    void navigate({
      to: '/contract-repository/$submissionId',
      params: { submissionId: resolvedParentId },
      search: { tabType: undefined, from: listFrom },
    });
  }

  function goList() {
    void navigate({
      to: '/contract-repository',
      search: listFrom ? { tabType: listFrom } : {},
    });
  }
  if (linkedQuery.isLoading || (needsRootSubmission && parentQuery.isLoading)) {
    return (
      <FeatureScrollPageSimple>
        <Card>
          <div className="clm-card-pad h-40 animate-pulse rounded-xl bg-brand-hover" />
        </Card>
      </FeatureScrollPageSimple>
    );
  }

  if (
    linkedQuery.error ||
    !linked ||
    !linked.isLinked ||
    (parentId &&
      linked.parentContractId &&
      linked.parentContractId !== parentId)
  ) {
    return (
      <FeatureScrollPageSimple>
        <div className="space-y-2">
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-brand-border"
            aria-label={t('common:back')}
            onClick={goList}
          >
            <ArrowLeftIcon className="h-4 w-4" aria-hidden />
          </button>
          <Card>
            <p className="clm-card-pad text-sm text-brand-muted">
              {t('contractRepository:errors.notFound')}
            </p>
          </Card>
        </div>
      </FeatureScrollPageSimple>
    );
  }

  const status = linked.lifecycleStatus;

  return (
    <FeatureScrollPageSimple>
      <div className="space-y-2 pb-8">
        {formQuery.data ? (
          <ContractDetailHeader
            submission={formQuery.data}
            onBack={goParent}
            statusBadge={<RepositoryStatusBadge status={status} />}
          />
        ) : (
          <header className="sticky top-0 z-20 -mx-1 mb-1 flex flex-wrap items-center justify-between gap-2 bg-clm-surface/95 px-1 py-2 backdrop-blur">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand-border text-brand-ink/70 hover:bg-brand-hover"
                aria-label={t('common:back')}
                title={t('common:back')}
                onClick={goParent}
              >
                <ArrowLeftIcon className="h-4 w-4" aria-hidden />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold text-foreground">
                  {linked.title}
                </h1>
                <p className="truncate font-mono text-xs text-brand-muted">
                  {linked.reference}
                </p>
              </div>
            </div>
            <RepositoryStatusBadge status={status} />
          </header>
        )}

        {formQuery.isLoading ? (
          <Card>
            <div className="clm-card-pad h-40 animate-pulse rounded-xl bg-brand-hover" />
          </Card>
        ) : null}

        {formQuery.error ? (
          <Card>
            <p className="clm-card-pad text-sm text-brand-muted">
              {t('contracts:detailNotFound')}
            </p>
          </Card>
        ) : null}

        {formQuery.data ? (
          <RepositorySubmissionPanels
            submission={formQuery.data}
            tabType={formTabType}
            showWorkflow
          />
        ) : null}
      </div>
    </FeatureScrollPageSimple>
  );
}
