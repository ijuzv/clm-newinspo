import { useNavigate, useParams } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { toast } from '../../form-builder/lib/toast.js';
import { useFormTemplate } from '../../form-builder/api/queries.js';
import {
  FeatureScrollPageSimple,
  PageLoadingPanel,
} from '../../rfp-management/components/procurement-ui.js';
import { PageHeader } from '../../../components/layout/page.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import {
  useProposalDetail,
  useProposalClarificationsForProposal,
  useResubmitProposal,
  useRespondProposalClarificationsBatch,
} from '../api/queries.js';
import { proposalVendorName } from '../lib/proposal-display.js';
import { applyProposalFieldDefaults } from '../../form-builder/lib/default-proposal-fields.js';
import { applyPricingAmountFromCriteria } from '../../form-builder/lib/pricing-criteria-total.js';
import { parseSchema } from '../../form-builder/lib/form-types.js';
import { buildSubmissionPayload, payloadToFormValues } from '../../form-builder/lib/form-field-utils.js';
import { ClarificationsStep } from '../components/proposal-edit-clarifications-step.js';
import { ProposalEditStep } from '../components/proposal-edit-step.js';
import {
  toClarificationDocumentPayloads,
  type CategorizedFileRef,
} from '../components/categorized-file-upload-field.js';

type Tab = 'clarifications' | 'edit';

export function ProposalEditUnderReviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { proposalId } = useParams({ strict: false }) as { proposalId: string };

  // Queries
  const detailQuery = useProposalDetail(proposalId);
  const rfpSubmissionId = detailQuery.data?.rfpSubmissionId ?? '';
  const clarificationsQuery = useProposalClarificationsForProposal(rfpSubmissionId, proposalId, {
    enabled: Boolean(rfpSubmissionId && proposalId),
  });
  const templateQuery = useFormTemplate(detailQuery.data?.proposalTemplateId ?? '');

  // Mutations
  const resubmitProposal = useResubmitProposal();
  const respondClarifications = useRespondProposalClarificationsBatch();

  // State
  const [currentTab, setCurrentTab] = useState<Tab>('clarifications');
  const [clarificationResponses, setClarificationResponses] = useState<Record<string, string>>({});
  const [clarificationDocuments, setClarificationDocuments] = useState<
    Record<string, CategorizedFileRef[]>
  >({});
  const [proposalValues, setProposalValues] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const proposal = detailQuery.data;
  const fields = useMemo(
    () =>
      applyProposalFieldDefaults(
        parseSchema(templateQuery.data?.schema).fields,
      ),
    [templateQuery.data?.schema],
  );
  const clarifications = clarificationsQuery.data?.items ?? [];

  // Hydrate form values on mount
  useEffect(() => {
    if (!proposal?.payload || !fields.length || Object.keys(proposalValues).length > 0) {
      return;
    }
    const next = payloadToFormValues(fields, proposal.payload ?? {});
    const toggle = fields.find(
      (field) => field.fieldKey === 'include_pricing_criteria',
    );
    if (
      toggle &&
      (next[toggle.id] === undefined ||
        next[toggle.id] === null ||
        next[toggle.id] === '')
    ) {
      next[toggle.id] =
        proposal.showPricingCriteria === false ? 'false' : 'true';
    }
    setProposalValues(applyPricingAmountFromCriteria(fields, next));
  }, [proposal?.payload, proposal?.showPricingCriteria, fields, proposalValues]);

  // Filter clarifications
  const pendingClarifications = useMemo(() => {
    return clarifications.filter((c) => {
      if (c.status === 'closed') return false;
      // Check if past closed date (if applicable)
      // For now, assume clarifications with 'closed' status are expired
      return true;
    });
  }, [clarifications]);

  const expiredClarifications = useMemo(() => {
    return clarifications.filter((c) => c.status === 'closed');
  }, [clarifications]);

  const isLoading =
    detailQuery.isLoading ||
    templateQuery.isLoading ||
    clarificationsQuery.isLoading;

  const isError =
    detailQuery.error ||
    clarificationsQuery.error ||
    templateQuery.error;

  if (isLoading) {
    return (
      <FeatureScrollPageSimple>
        <PageLoadingPanel message={t('common:loading')} />
      </FeatureScrollPageSimple>
    );
  }

  if (isError) {
    return (
      <FeatureScrollPageSimple>
        <p className="text-sm text-danger">
          {t('proposals:detail.loadError', {
            defaultValue: 'Failed to load proposal',
          })}
        </p>
      </FeatureScrollPageSimple>
    );
  }

  if (!proposal || !templateQuery.data) {
    return (
      <FeatureScrollPageSimple>
        <p className="text-sm text-danger">
          {t('proposals:detail.notFound', {
            defaultValue: 'Proposal not found',
          })}
        </p>
      </FeatureScrollPageSimple>
    );
  }

  async function handleSubmit(): Promise<void> {
    setIsSubmitting(true);

    // 1. Validate only OPEN clarifications are answered (not closed by date)
    const isClosed = (closedAt?: string | null) => {
      if (!closedAt) return false;
      return new Date(closedAt) <= new Date();
    };

    const openAndNotClosed = pendingClarifications.filter(
      (c) => (c.status?.toLowerCase() === 'open' || c.status === 'PENDING_RESPONSE') && !isClosed(c.closedAt),
    );

    console.log('[DEBUG] All clarifications:', JSON.stringify(clarifications, null, 2));
    console.log('[DEBUG] Pending clarifications:', JSON.stringify(pendingClarifications, null, 2));
    console.log('[DEBUG] Open and not closed:', JSON.stringify(openAndNotClosed, null, 2));
    console.log('[DEBUG] Clarification responses:', JSON.stringify(clarificationResponses, null, 2));

    const unansweredClarifications = openAndNotClosed.filter(
      (c) => !clarificationResponses[c.clarificationId]?.trim(),
    );

    console.log('[DEBUG] Unanswered clarifications:', JSON.stringify(unansweredClarifications, null, 2));
    console.log('[DEBUG] Open clarifications to send:', JSON.stringify(openAndNotClosed.map(c => ({
      id: c.clarificationId,
      status: c.status,
      closedAt: c.closedAt,
      response: clarificationResponses[c.clarificationId],
    })), null, 2));

    if (unansweredClarifications.length > 0) {
      console.error('[ERROR] Unanswered clarifications found, cannot submit');
      toast.error(
        t('proposals:clarifications.error.unanswered', {
          defaultValue: 'Please answer all pending clarifications before submitting',
        }),
      );
      setCurrentTab('clarifications');
      setIsSubmitting(false);
      return;
    }

    // 2. Validate proposal form (if applicable)
    // For now, we'll proceed without form validation
    // In a complete implementation, you'd validate required fields here

    try {
      // 3. Call batch clarifications API (only for open, not-closed clarifications)
      if (openAndNotClosed.length > 0) {
        const clarificationsPayload = openAndNotClosed.map((c) => ({
          clarificationId: c.clarificationId,
          vendorResponse: clarificationResponses[c.clarificationId].trim(),
          documents: toClarificationDocumentPayloads(
            clarificationDocuments[c.clarificationId] ?? [],
            c.categoryId ?? undefined,
          ),
        }));

        await respondClarifications.mutateAsync({
          rfpSubmissionId,
          proposalId,
          clarifications: clarificationsPayload,
        });
      }

      // 4. Call proposal resubmit API
      if (!proposal) return;
      const proposalPayload = buildSubmissionPayload(fields, proposalValues);
      console.log('[DEBUG ProposalEdit] Current form values:', JSON.stringify(proposalValues, null, 2));
      console.log('[DEBUG ProposalEdit] Built proposal payload:', JSON.stringify(proposalPayload, null, 2));
      console.log('[DEBUG ProposalEdit] Sending to resubmit API:', JSON.stringify({
        id: proposalId,
        body: {
          status: 'submit',
          payload: proposalPayload,
        },
      }, null, 2));

      await resubmitProposal.mutateAsync({
        id: proposalId,
        body: {
          status: 'submit',
          payload: proposalPayload,
          showPricingCriteria: proposal.showPricingCriteria,
        },
      });

      // 5. Show success and redirect
      toast.success(
        t('proposals:actions.updateSuccess', {
          defaultValue: 'Proposal updated successfully',
        }),
      );
      navigate({ to: `/proposals/view/${proposalId}` });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('proposals:actions.updateError', {
          defaultValue: 'Failed to update proposal',
        }),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <FeatureScrollPageSimple>
      <div className="space-y-6">
        <PageHeader
          title={t('proposals:editUnderReview.title', {
            defaultValue: 'Edit Proposal',
          })}
          description={proposalVendorName(proposal)}
        />

        {/* Tab Navigation */}
        <SegmentTabs
          value={currentTab}
          onChange={setCurrentTab}
          items={[
            {
              id: 'clarifications' as const,
              label: t('proposals:editUnderReview.tabs.clarifications', {
                defaultValue: `Clarifications (${pendingClarifications.length})`,
              }),
            },
            {
              id: 'edit' as const,
              label: t('proposals:editUnderReview.tabs.edit', {
                defaultValue: 'Edit Proposal',
              }),
            },
          ]}
          aria-label="Edit proposal steps"
        />

        {/* Step 1: Clarifications */}
        {currentTab === 'clarifications' && (
          <ClarificationsStep
            pendingClarifications={pendingClarifications}
            expiredClarifications={expiredClarifications}
            responses={clarificationResponses}
            documentsByClarification={clarificationDocuments}
            onResponseChange={(clarificationId, response) => {
              setClarificationResponses((prev) => ({
                ...prev,
                [clarificationId]: response,
              }));
            }}
            onDocumentsChange={(clarificationId, files) => {
              setClarificationDocuments((prev) => ({
                ...prev,
                [clarificationId]: files,
              }));
            }}
          />
        )}

        {/* Step 2: Edit Proposal */}
        {currentTab === 'edit' && (
          <ProposalEditStep
            fields={fields}
            values={proposalValues}
            errors={fieldErrors}
            schema={parseSchema(templateQuery.data?.schema)}
            onValuesChange={setProposalValues}
            onErrorsChange={setFieldErrors}
          />
        )}

        {/* Submit Button */}
        <div className="flex justify-end gap-3">
          <Button
            variant="secondary"
            onClick={() => navigate({ to: `/proposals/view/${proposalId}` })}
            disabled={isSubmitting}
          >
            {t('common:actions.cancel', { defaultValue: 'Cancel' })}
          </Button>
          {currentTab === 'clarifications' ? (
            <Button
              variant="success"
              onClick={() => setCurrentTab('edit')}
              disabled={isSubmitting}
            >
              {t('common:actions.next', { defaultValue: 'Next' })}
            </Button>
          ) : (
            <Button
              variant="success"
              onClick={() => void handleSubmit()}
              disabled={isSubmitting || respondClarifications.isPending || resubmitProposal.isPending}
            >
              {t('proposals:editUnderReview.submit', {
                defaultValue: 'Submit Changes',
              })}
            </Button>
          )}
        </div>
      </div>
    </FeatureScrollPageSimple>
  );
}
