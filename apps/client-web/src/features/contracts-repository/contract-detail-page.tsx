import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { Button } from '../form-builder/ui/button.js';
import { PageHeader } from '../../components/layout/page.js';
import { Card } from '../form-builder/ui/card.js';
import { FeatureScrollPageSimple } from '../rfp-management/components/procurement-ui.js';
import { toast } from '../form-builder/lib/toast.js';
import { CONTRACT_DETAIL_TAB_TYPES } from '../../lib/common/constants.js';
import { useFormSubmission } from '../contract-management/use-form-submission.js';
import { ContractDetailHeader } from '../contract-management/components/contract-detail-header.js';
import {
  useRepositoryAction,
  useRepositoryContract,
} from './api/queries.js';
import { SuspendContractModal } from './components/suspend-contract-modal.js';
import { RepositoryRenewalsSection } from './components/repository-renewals-section.js';
import { RepositoryStatusBadge } from './components/repository-status-badge.js';
import { RepositorySubmissionPanels } from './components/repository-submission-panels.js';
import { resolveRepositoryFormSubmissionId } from './lib/resolve-repository-submission-id.js';
import type { ContractRepositoryTabId } from '../../lib/permissions/index.js';
import { PERMISSIONS } from '../../lib/permissions/constants.js';
import { PermissionGate } from '../../lib/permissions/index.js';
import { dropDownApi } from '../form-builder/api/drop-down-api.js';

function parseListFrom(value: unknown): ContractRepositoryTabId | undefined {
  return value === 'myContracts' || value === 'teamContracts'
    ? value
    : undefined;
}

function isValidReason(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 10) return false;
  return trimmed.split(/\s+/).filter(Boolean).length >= 2;
}

export function ContractDetailPage(): React.ReactElement {
  const params = useParams({ strict: false });
  const contractId = params.submissionId ?? '';
  return <RepositoryRootDetailPage contractId={contractId} />;
}

function RepositoryRootDetailPage({
  contractId,
}: {
  contractId: string;
}): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { from?: string };
  const listFrom = parseListFrom(search.from);
  const listBackSearch = listFrom ? { tabType: listFrom } : undefined;
  const contractQuery = useRepositoryContract(contractId);
  const actionMut = useRepositoryAction();
  const [reasonOpen, setReasonOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const contract = contractQuery.data;

  // Old deep-links that used linked id on the parent route → dedicated linked page.
  useEffect(() => {
    if (!contract?.isLinked || !contract.parentContractId) return;
    void navigate({
      to: '/contract-repository/$submissionId/linked/$linkedId',
      params: {
        submissionId: contract.parentContractId,
        linkedId: contract.id,
      },
      search: { tabType: undefined, from: listFrom },
      replace: true,
    });
  }, [contract, navigate, listFrom]);

  const submissionId = resolveRepositoryFormSubmissionId({
    lifecycleStatus: contract?.lifecycleStatus ?? 'active',
    submissionRefId: contract?.submissionRefId ?? '',
    isLinked: false,
  });
  const formTabType = CONTRACT_DETAIL_TAB_TYPES.REPOSITORY;
  const formQuery = useFormSubmission(submissionId, formTabType);

  if (contractQuery.isLoading) {
    return (
      <FeatureScrollPageSimple>
        <PageHeader
          title={t('contracts:detailLoading')}
          backTo="/contract-repository"
          backSearch={listBackSearch}
        />
        <Card>
          <div className="clm-card-pad h-40 animate-pulse rounded-xl bg-brand-hover" />
        </Card>
      </FeatureScrollPageSimple>
    );
  }

  if (contractQuery.error || !contract || contract.isLinked) {
    return (
      <FeatureScrollPageSimple>
        <PageHeader
          title={t('contractRepository:errors.notFound')}
          backTo="/contract-repository"
          backSearch={listBackSearch}
        />
        <Card>
          <p className="clm-card-pad text-sm text-brand-muted">
            {t('contractRepository:errors.notFound')}
          </p>
        </Card>
      </FeatureScrollPageSimple>
    );
  }

  const status = contract.lifecycleStatus;
  const hasUpcomingLinked = contract.linked.some(
    (row) => row.lifecycleStatus === 'upcoming',
  );
  const showActions = status !== 'cancelled';
  const canRenew =
    status !== 'renewal' &&
    status !== 'upcoming' &&
    !hasUpcomingLinked &&
    (contract.canRenew ?? (status === 'active' || status === 'expired'));
  const canAmend =
    listFrom === 'teamContracts' && status === 'active' && !hasUpcomingLinked;
  const canOpenAmend =
    listFrom === 'teamContracts' &&
    status === 'amended' &&
    Boolean(contract.submissionRefId);
  // Suspend / Amend only from Team Contracts tab (`?from=teamContracts`).
  const canSuspend =
    listFrom === 'teamContracts' &&
    (status === 'active' || status === 'renewal' || status === 'upcoming');

  async function handleRenew() {
    if (!canRenew || busy) return;
    setBusy(true);
    try {
      const res = await actionMut.mutateAsync({
        id: contractId,
        action: 'renew',
      });
      const templates = await dropDownApi.templates('contract', 'published');
      const templateId = templates[0]?.id;
      if (!templateId) {
        toast.error(t('contracts:noPublishedContractForm'));
        return;
      }
      await navigate({
        to: '/contracts/new/$templateId',
        params: { templateId },
        search: {
          parentId: res.parentContractId ?? contractId,
          mode: undefined,
        },
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t('contracts:formLoadFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAmend() {
    if (!canAmend || busy) return;
    setBusy(true);
    try {
      const res = await actionMut.mutateAsync({
        id: contractId,
        action: 'amend',
      });
      if (!res.submissionId) {
        toast.error(t('contractRepository:errors.notFound'));
        return;
      }
      await navigate({
        to: '/contracts/$submissionId/edit',
        params: { submissionId: res.submissionId },
        search: { mode: 'amend' },
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t('contracts:formLoadFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  function handleOpenAmend() {
    if (!contract || !canOpenAmend || !contract.submissionRefId) return;
    void navigate({
      to: '/contracts/$submissionId/edit',
      params: { submissionId: contract.submissionRefId },
      search: { mode: 'amend' },
    });
  }

  function handleReasonSubmit(comments: string) {
    if (!reasonOpen || actionMut.isPending) return;
    void actionMut
      .mutateAsync({
        id: contractId,
        action: 'suspend',
        comments,
      })
      .then(() => {
        setReasonOpen(false);
        toast.success(t('contractRepository:suspendSuccess'));
      })
      .catch((err: unknown) => {
        toast.error(
          err instanceof Error
            ? err.message
            : t('contractRepository:suspendFailed'),
        );
      });
  }

  function openLinked(linkedId: string) {
    void navigate({
      to: '/contract-repository/$submissionId/linked/$linkedId',
      params: { submissionId: contractId, linkedId },
      search: { tabType: undefined, from: listFrom },
    });
  }

  const actions = showActions ? (
    <div className="flex flex-wrap gap-2">
      {canRenew ? (
        <PermissionGate permission={PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE}>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-amber-500 text-amber-800 hover:border-amber-600 hover:bg-amber-50 dark:text-amber-200 dark:hover:bg-amber-950/40"
            disabled={busy || actionMut.isPending}
            onClick={() => void handleRenew()}
          >
            {t('contractRepository:renewal')}
          </Button>
        </PermissionGate>
      ) : null}
      {canAmend ? (
        <PermissionGate permission={PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE}>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-indigo-500 text-indigo-800 hover:border-indigo-600 hover:bg-indigo-50 dark:text-indigo-200 dark:hover:bg-indigo-950/40"
            disabled={busy || actionMut.isPending}
            onClick={() => void handleAmend()}
          >
            {t('contractRepository:amend', { defaultValue: 'Amend' })}
          </Button>
        </PermissionGate>
      ) : null}
      {canOpenAmend ? (
        <PermissionGate permission={PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE}>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-indigo-500 text-indigo-800 hover:border-indigo-600 hover:bg-indigo-50 dark:text-indigo-200 dark:hover:bg-indigo-950/40"
            disabled={busy}
            onClick={handleOpenAmend}
          >
            {t('contractRepository:openAmend', {
              defaultValue: 'Open amendment',
            })}
          </Button>
        </PermissionGate>
      ) : null}
      {canSuspend ? (
        <PermissionGate
          permission={PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE}
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-red-500 text-red-700 hover:border-red-600 hover:bg-red-50 dark:text-red-200 dark:hover:bg-red-950/40"
            disabled={actionMut.isPending}
            onClick={() => setReasonOpen(true)}
          >
            {t('contractRepository:suspend')}
          </Button>
        </PermissionGate>
      ) : null}
    </div>
  ) : null;

  return (
    <FeatureScrollPageSimple>
      <div className="space-y-2 pb-8">
        {formQuery.data ? (
          <ContractDetailHeader
            submission={formQuery.data}
            backTo="/contract-repository"
            backSearch={listBackSearch}
            statusBadge={<RepositoryStatusBadge status={status} />}
            actions={actions}
          />
        ) : (
          <PageHeader
            title={contract.title}
            description={contract.reference}
            backTo="/contract-repository"
            backSearch={listBackSearch}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <RepositoryStatusBadge status={status} />
                {actions}
              </div>
            }
          />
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
          />
        ) : null}

        <RepositoryRenewalsSection
          items={contract.linked ?? []}
          onOpen={openLinked}
        />

        <SuspendContractModal
          open={reasonOpen}
          submitting={actionMut.isPending}
          isValidComment={isValidReason}
          onClose={() => setReasonOpen(false)}
          onSubmit={handleReasonSubmit}
        />
      </div>
    </FeatureScrollPageSimple>
  );
}
