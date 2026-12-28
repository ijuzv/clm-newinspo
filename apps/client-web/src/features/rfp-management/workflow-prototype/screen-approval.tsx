import { Button } from '../../form-builder/ui/button.js';
import { toastSuccess } from '../../user-management/components/shared/toast-feedback.js';
import { money, useWorkflowWire } from './state.js';
import {
  WireDetailHeader,
  WireDocumentsCard,
  WireFact,
  WireOverviewCard,
  WireSectionCard,
  WireVendorsCard,
} from './wire-layout.js';
import { WireWorkflowStrip } from './wire-workflow-strip.js';
import { WIRE_EVALUATION_RFP_ID } from './constants.js';
import { Link } from '@tanstack/react-router';

function Block({ label, text }: { label: string; text: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-brand-muted">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm font-medium text-foreground">
        {text}
      </dd>
    </div>
  );
}

export function ScreenApproval() {
  const { state, dispatch } = useWorkflowWire();
  const { rfp } = state;
  const approved = state.rfpApprovalSteps.every((s) => s.status === 'completed');
  const currentStep = state.rfpApprovalSteps.find(
    (s) => s.status === 'pending',
  );

  const actions = (
    <>
      <Button
        type="button"
        size="sm"
        variant="warning"
        onClick={() => toastSuccess('Clarification requested (mock)')}
      >
        Request Clarification
      </Button>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        onClick={() => toastSuccess('RFP rejected (mock)')}
      >
        Reject
      </Button>
      <Button
        type="button"
        size="sm"
        variant="success"
        disabled={approved}
        onClick={() => {
          dispatch({ type: 'approve_rfp' });
          toastSuccess('RFP approved');
        }}
      >
        Approve
      </Button>
      {approved ? (
        <Button type="button" size="sm" variant="outline" asChild>
          <Link
            to="/proposals/evaluation/$rfpId"
            params={{ rfpId: WIRE_EVALUATION_RFP_ID }}
          >
            Continue to Proposal Evaluation →
          </Link>
        </Button>
      ) : null}
    </>
  );

  return (
    <div className="space-y-2 pb-8">
      <WireDetailHeader actions={actions} />

      <WireWorkflowStrip
        title="Workflow"
        currentId={currentStep?.id}
        levels={state.rfpApprovalSteps.map((s) => ({
          id: s.id,
          roleName: s.label,
          status: s.status,
          detail: s.role,
        }))}
      />

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <WireOverviewCard rfp={rfp} />
        <WireDocumentsCard documents={rfp.documents} />
      </div>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <WireSectionCard title="RFP details">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <WireFact label="Reference" value={rfp.reference} />
            <WireFact label="RFP Type" value={rfp.type} />
            <WireFact label="Budget Type" value={rfp.budgetType} />
            <WireFact
              label="Includes tax"
              value={rfp.includesTax ? 'yes' : 'no'}
            />
            <WireFact label="Payment Terms" value={rfp.paymentTerms} />
            <WireFact
              label="Allow proposal revision"
              value={rfp.allowProposalRevision ? 'yes' : 'no'}
            />
            <WireFact
              label="Budget range"
              value={`${money(rfp.minimumBudget, rfp.currency)} – ${money(rfp.maximumBudget, rfp.currency)}`}
            />
            <WireFact label="Expected award" value={rfp.expectedAwardDate} />
          </dl>
        </WireSectionCard>

        <WireSectionCard title="Key dates">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <WireFact label="Submission Start" value={rfp.submissionStart} />
            <WireFact
              label="Submission Deadline"
              value={rfp.submissionDeadline}
            />
            <WireFact
              label="Vendor Question Deadline"
              value={rfp.vendorQuestionDeadline}
            />
            <WireFact
              label="Evaluation Start"
              value={rfp.evaluationStartDate}
            />
            <WireFact label="Expected Award" value={rfp.expectedAwardDate} />
          </dl>
        </WireSectionCard>
      </div>

      <WireVendorsCard vendors={rfp.vendors} />

      <WireSectionCard title="Requirements & evaluation">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Block label="Description" text={rfp.description} />
          <Block label="Scope of Work" text={rfp.scopeOfWork} />
          <Block label="Business Requirements" text={rfp.businessRequirements} />
          <Block
            label="Technical Requirements"
            text={rfp.technicalRequirements}
          />
          <Block
            label="Expected Deliverables"
            text={rfp.expectedDeliverables}
          />
          <Block label="Required Services" text={rfp.requiredServices} />
          <Block label="Expected Outcomes" text={rfp.expectedOutcomes} />
          <Block
            label="Implementation Requirements"
            text={rfp.implementationRequirements}
          />
          <Block label="Support Requirements" text={rfp.supportRequirements} />
          <Block
            label="Vendor Qualifications"
            text={rfp.vendorQualifications}
          />
          <Block
            label="Compliance Requirements"
            text={rfp.complianceRequirements}
          />
          <Block label="Payment Schedule" text={rfp.paymentSchedule} />
          <Block
            label="Evaluation Criteria"
            text={
              rfp.includeEvaluationCriteria
                ? rfp.evaluationCriteria
                : 'Not included (false)'
            }
          />
        </div>
      </WireSectionCard>
    </div>
  );
}
