import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { Spinner } from '@heroui/react';
import { fetchTicket } from '../../tenant-management/api/tenants-api.js';
import { TicketFormFields } from '../../tenant-management/components/ticket-form-fields.js';
import {
  BackLink,
  Page,
  PageHeader,
  Panel,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { ErrorPage } from '../../../components/ui/index.js';

export function SupportTicketDetailPage() {
  const { ticketId } = useParams({ strict: false }) as { ticketId: string };

  const query = useQuery({
    queryKey: ['ticket', ticketId],
    queryFn: () => fetchTicket(ticketId),
  });

  if (query.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-20">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }

  if (query.isError || !query.data) {
    return (
      <Page narrow>
        <ErrorPage
          error={query.error}
          status={404}
          title="Ticket not found"
          backTo="/workspace/support"
          backLabel="Support"
          onRetry={() => void query.refetch()}
        />
      </Page>
    );
  }

  const ticket = query.data;

  return (
    <Page narrow>
      <PageHeader
        back={<BackLink to="/workspace/support" label="Support" />}
        eyebrow="Tenant Workspace"
        title="Ticket"
        description="View-only. Raise a new ticket if you need further help."
        actions={
          <StatusBadge
            status={ticket.status.toLowerCase()}
            label={ticket.status}
          />
        }
      />
      <Panel>
        <TicketFormFields
          subject={ticket.subject}
          description={ticket.description}
          disabled
        />
        {(ticket.comments ?? []).length ? (
          <div className="mx-auto mt-6 w-full max-w-xl space-y-2 border-t border-[var(--admin-border)] pt-4">
            <p className="text-sm font-medium">Updates</p>
            {(ticket.comments ?? []).map((c) => (
              <p
                key={c.id}
                className="rounded-lg border-l-2 border-[var(--admin-border)] px-3 py-2 text-sm"
              >
                {c.body}
              </p>
            ))}
          </div>
        ) : null}
      </Panel>
    </Page>
  );
}
