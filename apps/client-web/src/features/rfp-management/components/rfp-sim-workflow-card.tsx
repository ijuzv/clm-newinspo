import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { Button } from '../../form-builder/ui/button.js';
import { simActionFlags, type RfpLifecycleState, type SimRole } from '../lib/rfp-lifecycle-sim.js';

type ApproverAction = 'approve' | 'reject' | 'clarify';

export function RfpSimWorkflowCard({
  state,
  role,
  onSubmitForApproval,
  onApprove,
  onReject,
  onRequestClarification,
  onInviteVendors,
  onStartEvaluation,
}: {
  state: RfpLifecycleState;
  role: SimRole;
  onSubmitForApproval: () => void;
  onApprove: () => void;
  onReject: () => void;
  onRequestClarification: () => void;
  onInviteVendors: () => void;
  onStartEvaluation: () => void;
}) {
  const { t } = useTranslation();
  const [action, setAction] = useState<ApproverAction | null>(null);
  const flags = simActionFlags(state, role);

  const confirmCopy =
    action === 'reject'
      ? {
          title: t('rfp:sim.workflow.rejectTitle'),
          body: t('rfp:sim.workflow.rejectBody'),
          warning: t('rfp:sim.workflow.rejectWarning'),
          confirm: t('rfp:sim.workflow.reject'),
          variant: 'destructive' as const,
          run: onReject,
        }
      : action === 'clarify'
        ? {
            title: t('rfp:sim.workflow.clarifyTitle'),
            body: t('rfp:sim.workflow.clarifyBody'),
            warning: t('rfp:sim.workflow.clarifyWarning'),
            confirm: t('rfp:sim.workflow.requestClarification'),
            variant: 'default' as const,
            run: onRequestClarification,
          }
        : {
            title: t('rfp:sim.workflow.approveTitle'),
            body: t('rfp:sim.workflow.approveBody'),
            warning: t('rfp:sim.workflow.approveWarning'),
            confirm: t('rfp:sim.workflow.approve'),
            variant: 'default' as const,
            run: onApprove,
          };

  return (
    <>
      {flags.canSubmit ? (
        <Button size="sm" variant="outline" onClick={onSubmitForApproval}>
          {t('rfp:sim.workflow.submitForApproval')}
        </Button>
      ) : null}
      {flags.canInvite ? (
        <Button size="sm" variant="outline" onClick={onInviteVendors}>
          {t('rfp:sim.workflow.inviteVendors')}
        </Button>
      ) : null}
      {flags.canStartEval ? (
        <Button size="sm" variant="outline" onClick={onStartEvaluation}>
          {t('rfp:sim.workflow.startEvaluation')}
        </Button>
      ) : null}
      {flags.canAct ? (
        <>
          <Button size="sm" variant="warning" onClick={() => setAction('clarify')}>
            {t('rfp:sim.workflow.requestClarification')}
          </Button>
          <Button size="sm" variant="destructive" onClick={() => setAction('reject')}>
            {t('rfp:sim.workflow.reject')}
          </Button>
          <Button size="sm" variant="success" onClick={() => setAction('approve')}>
            {t('rfp:sim.workflow.approve')}
          </Button>
        </>
      ) : null}
      <ConfirmDialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
        title={confirmCopy.title}
        description={confirmCopy.body}
        warning={confirmCopy.warning}
        confirmLabel={confirmCopy.confirm}
        cancelLabel={t('rfp:sim.actions.cancel')}
        variant={confirmCopy.variant}
        onConfirm={confirmCopy.run}
      />
    </>
  );
}
