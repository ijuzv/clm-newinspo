import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import { Button } from '../../form-builder/ui/button.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import { ScreenProposals } from '../../rfp-management/workflow-prototype/screen-proposals.js';
import {
  activeApproverRole,
  evaluationGate,
  useWorkflowWire,
  WorkflowWireProvider,
} from '../../rfp-management/workflow-prototype/state.js';
import { WireStatusBadge } from '../../rfp-management/workflow-prototype/wire-layout.js';

function EvaluationBody() {
  const { state, dispatch } = useWorkflowWire();
  const gate = evaluationGate(state);
  const activeRole = activeApproverRole(state.proposals);
  const statusLabel = activeRole
    ? `Current: ${activeRole}`
    : gate.canProceed
      ? 'Ready for evaluation'
      : 'Under evaluation';

  return (
    <FeatureScrollPage
      demo
      header={
        <PageHeader
          title="RFP Workflow"
          description={state.rfp.name}
          status={
            <WireStatusBadge
              label={statusLabel}
              tone={gate.canProceed ? 'success' : 'warning'}
            />
          }
          backTo="/proposals"
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => dispatch({ type: 'reset' })}
            >
              <ArrowPathIcon className="me-1.5 size-4" aria-hidden />
              Reset
            </Button>
          }
        />
      }
    >
      <ScreenProposals />
    </FeatureScrollPage>
  );
}

/** Proposals list → evaluation detail. */
export function ProposalEvaluationPage() {
  return (
    <WorkflowWireProvider>
      <EvaluationBody />
    </WorkflowWireProvider>
  );
}
