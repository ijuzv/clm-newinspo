import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  claimTicket,
  escalateTicket,
  resolveTicket,
  type SupportTicket,
} from '../api/tenants-api.js';
import { Button, TextArea } from '../../../components/ui/index.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import { StatusBadge } from './ui.js';

type Props = {
  ticket: SupportTicket;
  fromMine?: boolean;
};

export function TicketDetailBody({ ticket, fromMine = false }: Props) {
  const queryClient = useQueryClient();
  const { profile } = useProfileStore();
  const [escalateOpen, setEscalateOpen] = useState(false);
  const [escalateReason, setEscalateReason] = useState('');
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveComment, setResolveComment] = useState('');
  const canEscalate =
    ticket.status === 'CLAIMED' &&
    fromMine &&
    ticket.claimedBy === profile?.id;

  const refresh = () =>
    refreshQueries(queryClient, ['ticket', ticket.id], ['tenant-tickets']);

  const claimMutation = useMutation({
    mutationFn: () => claimTicket(ticket.id),
    onSuccess: async () => {
      await refresh();
      toastSuccess('Ticket claimed');
    },
    onError: (e) => toastError(getErrorMessage(e, 'Claim failed')),
  });

  const escalateMutation = useMutation({
    mutationFn: () => escalateTicket(ticket.id, escalateReason.trim()),
    onSuccess: async () => {
      await refresh();
      setEscalateOpen(false);
      setEscalateReason('');
      toastSuccess('Ticket escalated');
    },
    onError: (e) => toastError(getErrorMessage(e, 'Escalate failed')),
  });

  const resolveMutation = useMutation({
    mutationFn: () => resolveTicket(ticket.id, resolveComment.trim()),
    onSuccess: async () => {
      await refresh();
      setResolveOpen(false);
      setResolveComment('');
      toastSuccess('Ticket resolved');
    },
    onError: (e) => toastError(getErrorMessage(e, 'Resolve failed')),
  });

  return (
    <div className="mx-auto w-full max-w-xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status={ticket.status.toLowerCase()} label={ticket.status} />
        <p className="text-xs text-[var(--admin-muted)]">
          {new Date(ticket.createdAt).toLocaleString()}
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-[var(--admin-border)] p-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--admin-muted)]">
            Subject
          </p>
          <p className="mt-1 font-medium">{ticket.subject}</p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--admin-muted)]">
            Description
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm">{ticket.description}</p>
        </div>
        {ticket.escalateReason ? (
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--admin-muted)]">
              Escalate reason
            </p>
            <p className="mt-1 text-sm">{ticket.escalateReason}</p>
          </div>
        ) : null}
      </div>

      {(ticket.comments ?? []).length ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Comments</p>
          <ul className="space-y-2">
            {(ticket.comments ?? []).map((c) => (
              <li
                key={c.id}
                className="rounded-lg border-l-2 border-[var(--admin-border)] bg-[var(--admin-muted-bg,rgba(0,0,0,0.03))] px-3 py-2 text-sm"
              >
                <p>{c.body}</p>
                <p className="mt-1 text-xs text-[var(--admin-muted)]">
                  {new Date(c.createdAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {ticket.status === 'RAISED' ? (
          <PermissionGate code={PERMISSIONS.CLAIM_TICKET}>
            <Button
              size="sm"
              className="w-full sm:w-auto"
              isPending={claimMutation.isPending}
              onPress={() => claimMutation.mutate()}
            >
              Claim
            </Button>
          </PermissionGate>
        ) : null}
        {canEscalate ? (
          <PermissionGate code={PERMISSIONS.ESCALATE_TICKET}>
            <Button
              size="sm"
              className="w-full sm:w-auto"
              onPress={() => setEscalateOpen((v) => !v)}
            >
              Escalate
            </Button>
          </PermissionGate>
        ) : null}
        {ticket.status === 'ESCALATED' ? (
          <PermissionGate code={PERMISSIONS.RESOLVE_TICKET}>
            <Button
              size="sm"
              className="w-full sm:w-auto"
              onPress={() => setResolveOpen((v) => !v)}
            >
              Resolve
            </Button>
          </PermissionGate>
        ) : null}
      </div>

      {escalateOpen ? (
        <div className="space-y-2 rounded-xl border border-[var(--admin-border)] p-4">
          <TextArea
            id="esc-reason"
            label="Escalate reason"
            rows={3}
            value={escalateReason}
            onChange={setEscalateReason}
          />
          <Button
            size="sm"
            isDisabled={!escalateReason.trim()}
            isPending={escalateMutation.isPending}
            onPress={() => escalateMutation.mutate()}
          >
            Confirm escalate
          </Button>
        </div>
      ) : null}

      {resolveOpen ? (
        <div className="space-y-2 rounded-xl border border-[var(--admin-border)] p-4">
          <TextArea
            id="res-comment"
            label="Resolve comment"
            rows={3}
            value={resolveComment}
            onChange={setResolveComment}
          />
          <Button
            size="sm"
            isDisabled={!resolveComment.trim()}
            isPending={resolveMutation.isPending}
            onPress={() => resolveMutation.mutate()}
          >
            Confirm resolve
          </Button>
        </div>
      ) : null}
    </div>
  );
}
