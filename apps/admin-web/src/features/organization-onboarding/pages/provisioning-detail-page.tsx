import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import {
  fetchProvisioning,
  provisioningAction,
  type ProvisioningDetail,
} from '../api/provisioning-api.js';
import { ProvisioningInfraForm } from '../components/provisioning-infra-form.js';
import {
  BackLink,
  Button,
  Card,
  Dialog,
  ErrorPage,
  Select,
  TextArea,
} from '../../../components/ui/index.js';
import {
  Page,
  PageHeader,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { usePermissions } from '../../../lib/profile/store.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import {
  adminFetch,
  getErrorMessage,
  refreshQueries,
} from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';
import { formatStatusLabel } from '../../../lib/format-status.js';

type UserOption = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

type StepLog = ProvisioningDetail['stepLogs'][number];

function activityEntry(log: StepLog, stepName: string | undefined) {
  const when = new Date(log.createdAt).toLocaleString();
  const actor = log.actorName || 'Unknown user';
  const legacy = log.reason?.match(/^Reassigned to (.+) by (.+)$/);
  if (log.toStatus === 'claimed') {
    return { title: `Claimed by ${actor} on ${when}` };
  }
  if (log.toStatus === 'reassigned') {
    return {
      title: `Reassigned by ${actor} to ${log.reason?.trim() || 'Unknown user'} on ${when}`,
    };
  }
  if (legacy) {
    return { title: `Reassigned by ${legacy[2]} to ${legacy[1]} on ${when}` };
  }
  const action = formatStatusLabel(log.toStatus).toLowerCase();
  return {
    title: `${stepName ?? 'Step'} ${action} by ${actor} on ${when}`,
    comment: log.reason?.trim() || undefined,
  };
}

export function ProvisioningDetailPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { isAdmin } = usePermissions();
  const { jobId } = useParams({ strict: false }) as { jobId: string };
  const search = useSearch({ strict: false }) as {
    from?: 'mine' | 'queue' | 'all';
  };
  const fromMine = search.from === 'mine';
  const fromQueue = search.from === 'queue';
  const fromAll = search.from === 'all';
  const [reassignOpen, setReassignOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [stepOpen, setStepOpen] = useState(false);
  const [assigneeId, setAssigneeId] = useState('');
  const [stepId, setStepId] = useState<string | null>(null);
  const [stepStatus, setStepStatus] = useState('completed');
  const [reason, setReason] = useState('');

  const query = useQuery({
    queryKey: ['provisioning', jobId],
    queryFn: () => fetchProvisioning(jobId),
  });

  const usersQuery = useQuery({
    queryKey: ['um-users-brief'],
    queryFn: () =>
      adminFetch<UserOption[]>(
        '/user-management/users?roleCode=devops&status=active',
      ),
    enabled: isAdmin && reassignOpen,
  });

  const actionMutation = useMutation({
    mutationFn: (body: Parameters<typeof provisioningAction>[1]) =>
      provisioningAction(jobId, body),
    onSuccess: async (result, variables) => {
      await refreshQueries(
        queryClient,
        ['provisioning', jobId],
        ['provisionings'],
        ['tenants'],
        ['tenants-activation'],
      );
      toastSuccess(result.message || 'Saved');
      setReassignOpen(false);
      setCompleteOpen(false);
      setStepOpen(false);
      setReason('');
      setStepId(null);
      if (variables.type === 'claim') {
        void navigate({
          to: '/organizations/provisioning',
          search: { tab: 'queue' },
          replace: true,
        });
      }
    },
    onError: (err: unknown, variables) => {
      const message = getErrorMessage(err);
      toastError(message);
      if (
        variables.type === 'reassign' &&
        message.includes('Cannot reassign a completed job')
      ) {
        setReassignOpen(false);
      }
    },
  });

  const jobPreview = query.data;
  const stepNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const step of jobPreview?.steps ?? []) {
      map.set(step.id, step.stepDef.name);
    }
    return map;
  }, [jobPreview]);

  const activeStep = useMemo(
    () =>
      jobPreview?.steps.find(
        (s: ProvisioningDetail['steps'][number]) => s.id === stepId,
      ) ?? null,
    [jobPreview, stepId],
  );

  if (query.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-20">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }

  if (query.isError) {
    return (
      <Page narrow>
        <ErrorPage
          error={query.error}
          backTo="/organizations/provisioning"
          backLabel="Provisioning"
          onRetry={() => void query.refetch()}
        />
      </Page>
    );
  }

  if (!query.data) {
    return (
      <Page narrow>
        <ErrorPage
          status={404}
          title="Provisioning job not found"
          backTo="/organizations/provisioning"
          backLabel="Provisioning"
          onRetry={() => void query.refetch()}
        />
      </Page>
    );
  }

  const job = query.data;
  const needsReason =
    stepStatus === 'blocked' ||
    (activeStep?.status === 'completed' && stepStatus !== 'completed');
  const pending = actionMutation.isPending;
  // Update / complete only in My tasks context (assignee + from=mine).
  const showStepActions = job.canUpdateSteps && fromMine;
  const showComplete =
    job.canComplete && job.status !== 'completed' && showStepActions;

  return (
    <Page>
      <PageHeader
        back={
          <BackLink to="/organizations/provisioning" label="Provisioning" />
        }
        title={job.tenant.name}
        description={`${job.tenant.displayId} · ${job.tenant.slug}`}
        actions={
          <div className="admin-cta-row">
            <StatusBadge status={job.status} />
            {fromQueue && !job.claimedBy ? (
              <PermissionGate codes={[PERMISSIONS.RUN_PROVISIONING]}>
                <Button
                  size="sm"
                  isDisabled={pending}
                  isPending={pending}
                  onPress={() => actionMutation.mutate({ type: 'claim' })}
                >
                  Claim
                </Button>
              </PermissionGate>
            ) : null}
            {fromAll && isAdmin && job.status === 'inprogress' ? (
              <Button
                size="sm"
                variant="secondary"
                isDisabled={pending}
                onPress={() => {
                  setAssigneeId('');
                  setReassignOpen(true);
                }}
              >
                Reassign
              </Button>
            ) : null}
            {showComplete ? (
              <PermissionGate codes={[PERMISSIONS.RUN_PROVISIONING]}>
                <Button
                  size="sm"
                  tone="success"
                  isDisabled={pending}
                  onPress={() => setCompleteOpen(true)}
                >
                  Complete provision
                </Button>
              </PermissionGate>
            ) : null}
          </div>
        }
      />

      <div className="ui-detail-body">
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card title="Checklist">
            <div className="admin-step-list space-y-3">
              {job.steps.map((step) => (
                <div
                  key={step.id}
                  className={`admin-step-row${step.status === 'completed' ? ' is-done' : ''}`}
                >
                  <div className="min-w-0">
                    <div className="font-medium">{step.stepDef.name}</div>
                    {step.stepDef.description ? (
                      <div className="text-xs text-[var(--admin-muted)]">
                        {step.stepDef.description}
                      </div>
                    ) : null}
                    <div className="mt-1">
                      <StatusBadge status={step.status} />
                    </div>
                  </div>
                  {showStepActions ? (
                    <PermissionGate codes={[PERMISSIONS.EDIT_PROVISIONING]}>
                      <Button
                        size="sm"
                        variant="secondary"
                        isDisabled={pending}
                        onPress={() => {
                          const next =
                            step.status === 'completed'
                              ? 'in_progress'
                              : 'completed';
                          setStepId(step.id);
                          setStepStatus(next);
                          setReason('');
                          setStepOpen(true);
                        }}
                      >
                        {step.status === 'completed'
                          ? 'Change status'
                          : 'Update'}
                      </Button>
                    </PermissionGate>
                  ) : null}
                </div>
              ))}
            </div>
          </Card>

          <Card title="Activity log">
            <ul className="max-h-[28rem] space-y-3 overflow-auto text-sm">
              {job.stepLogs.map((log) => {
                const entry = activityEntry(log, stepNameById.get(log.stepId));
                return (
                  <li
                    key={log.id}
                    className="border-b border-[var(--admin-border)] pb-2"
                  >
                    <div className="font-medium">{entry.title}</div>
                    {entry.comment ? (
                      <div className="text-xs text-[var(--admin-muted)]">
                        {entry.comment}
                      </div>
                    ) : null}
                  </li>
                );
              })}
              {job.stepLogs.length === 0 ? (
                <li className="text-[var(--admin-muted)]">
                  No log entries yet.
                </li>
              ) : null}
            </ul>
          </Card>
        </div>
      </div>

      <Dialog
        open={reassignOpen}
        onOpenChange={setReassignOpen}
        title="Reassign provisioning"
        description="Choose a DevOps user to own this job."
        confirmLabel="Reassign"
        confirming={pending}
        confirmDisabled={!assigneeId}
        onConfirm={() =>
          actionMutation.mutate({ type: 'reassign', userId: assigneeId })
        }
      >
        <Select
          label="Assignee"
          popoverLayer="modal"
          placeholder="Select user…"
          value={assigneeId}
          onChange={setAssigneeId}
          options={(usersQuery.data ?? []).map((u) => ({
            id: u.id,
            label: `${u.firstName} ${u.lastName} (${u.email})`,
          }))}
        />
      </Dialog>

      <Dialog
        open={completeOpen}
        onOpenChange={setCompleteOpen}
        title="Complete Infrastructure Provisioning"
        description="Fill in the CloudFormation deployment outputs below to update the infrastructure database and mark this tenant as provisioned."
        hideFooter
      >
        <ProvisioningInfraForm
          tenantSlug={job.tenant.slug}
          tenantName={job.tenant.name}
          regionCode={job.tenant.region?.code}
          submitting={pending}
          onCancel={() => setCompleteOpen(false)}
          onSubmit={(data) => {
            actionMutation.mutate({
              type: 'complete',
              stage: data.stage,
              message: data.message,
              infra: data.infra,
            });
          }}
        />
      </Dialog>

      <Dialog
        open={stepOpen}
        onOpenChange={(open) => {
          setStepOpen(open);
          if (!open) setStepId(null);
        }}
        title={activeStep?.stepDef.name ?? 'Update step'}
        description="Update the step status. A reason is required when reporting an issue or reopening a completed step."
        confirmLabel="Save"
        confirming={pending}
        confirmDisabled={needsReason && !reason.trim()}
        onConfirm={() => {
          if (!stepId || pending) return;
          actionMutation.mutate({
            type: 'update_step',
            stepId,
            status: stepStatus,
            reason: reason.trim() || undefined,
          });
        }}
      >
        <div className="space-y-3">
          <Select
            label="Status"
            popoverLayer="modal"
            value={stepStatus}
            onChange={setStepStatus}
            options={[
              { id: 'pending', label: 'Pending' },
              { id: 'in_progress', label: 'In progress' },
              { id: 'blocked', label: 'Blocked / issue' },
              { id: 'completed', label: 'Completed' },
            ]}
          />
          {needsReason ? (
            <TextArea
              label="Reason"
              required
              rows={3}
              value={reason}
              onChange={setReason}
            />
          ) : null}
        </div>
      </Dialog>
    </Page>
  );
}
