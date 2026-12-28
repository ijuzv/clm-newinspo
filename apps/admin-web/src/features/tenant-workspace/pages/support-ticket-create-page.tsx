import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Spinner } from '@heroui/react';
import { fetchTenants, raiseTicket } from '../../tenant-management/api/tenants-api.js';
import {
  TicketFormFields,
  useTicketFormDraft,
} from '../../tenant-management/components/ticket-form-fields.js';
import {
  BackLink,
  Page,
  PageHeader,
  Panel,
} from '../../tenant-management/components/ui.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';

export function SupportTicketCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { subject, setSubject, description, setDescription } =
    useTicketFormDraft();

  const tenantQuery = useQuery({
    queryKey: ['tenants', 'workspace-support'],
    queryFn: fetchTenants,
  });
  const tenant = tenantQuery.data?.[0];

  const mutation = useMutation({
    mutationFn: () => {
      if (!tenant) throw new Error('No tenant');
      return raiseTicket(tenant.id, { subject, description });
    },
    onSuccess: async (ticket) => {
      await refreshQueries(queryClient, ['tenant-tickets', tenant!.id]);
      toastSuccess('Ticket created');
      void navigate({
        to: '/workspace/support/$ticketId',
        params: { ticketId: ticket.id },
      });
    },
    onError: (e) => toastError(getErrorMessage(e, 'Create failed')),
  });

  if (tenantQuery.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-20">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }

  return (
    <Page narrow>
      <PageHeader
        back={<BackLink to="/workspace/support" label="Support" />}
        eyebrow="Tenant Workspace"
        title="Create ticket"
        description="Describe the issue. We’ll follow up by email."
      />
      <Panel>
        {!tenant ? (
          <p className="text-sm text-[var(--admin-muted)]">
            No tenant found for your account.
          </p>
        ) : (
          <TicketFormFields
            subject={subject}
            description={description}
            submitting={mutation.isPending}
            onSubjectChange={setSubject}
            onDescriptionChange={setDescription}
            onSubmit={() => mutation.mutate()}
          />
        )}
      </Panel>
    </Page>
  );
}
