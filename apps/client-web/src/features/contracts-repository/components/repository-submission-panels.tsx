import type { ReactElement } from 'react';
import { ContractAttachmentsCard } from '../../contract-management/components/contract-attachments-card.js';
import { ContractDetailsCard } from '../../contract-management/components/contract-details-card.js';
import { ContractOverviewCard } from '../../contract-management/components/contract-overview-card.js';
import { ContractQuestionnaireCards } from '../../contract-management/components/contract-questionnaire-cards.js';
import { ContractWorkflowPreview } from '../../contract-management/components/contract-workflow-preview.js';
import type { ContractDetailTabType } from '../../../lib/common/constants.js';
import type { GetFormSubmissionResult } from '../../contract-management/types.js';

/**
 * Form-detail panels for repository — same layout as contract detail.
 * Workflow (history + AI summary) is optional; used on linked detail only.
 * No approval actions. Workflow strip is omitted when empty or disabled.
 */
export function RepositorySubmissionPanels({
  submission,
  tabType,
  showWorkflow = false,
}: {
  submission: GetFormSubmissionResult;
  tabType: ContractDetailTabType;
  showWorkflow?: boolean;
}): ReactElement {
  const hasWorkflow =
    showWorkflow && Boolean(submission.workflowPreview?.levels?.length);

  return (
    <div className="space-y-2">
      {hasWorkflow ? (
        <ContractWorkflowPreview
          workflow={submission.workflowPreview}
          currentLevelOrder={submission.actions.currentLevelOrder}
          activity={submission.activity}
          title={submission.title}
          summary={submission.summary}
          aiSummary={submission.aiSummary}
        />
      ) : null}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <ContractOverviewCard submission={submission} />
        <ContractAttachmentsCard submission={submission} />
      </div>
      <ContractDetailsCard submission={submission} />
      <ContractQuestionnaireCards questionnaires={submission.questionnaires} />
    </div>
  );
}
