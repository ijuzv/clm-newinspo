import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Spinner } from '@heroui/react';
import {
  fetchTenantTickets,
  fetchTenants,
} from '../../tenant-management/api/tenants-api.js';
import { TicketList } from '../../tenant-management/components/ticket-list.js';
import {
  Page,
  PageHeader,
  Panel,
} from '../../tenant-management/components/ui.js';
import { Button } from '../../../components/ui/index.js';
import { moduleIcon } from '../../../lib/shell/module-icons.js';

export function SupportWorkspacePage() {
  const navigate = useNavigate();
  const SupportIcon = moduleIcon('LifebuoyIcon');

  const tenantQuery = useQuery({
    queryKey: ['tenants', 'workspace-support'],
    queryFn: fetchTenants,
  });
  const tenant = tenantQuery.data?.[0];

  const ticketsQuery = useQuery({
    queryKey: ['tenant-tickets', tenant?.id, 'all'],
    queryFn: () => fetchTenantTickets(tenant!.id, 'all'),
    enabled: Boolean(tenant?.id),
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
        icon={SupportIcon}
        eyebrow="Tenant Workspace"
        title="Support"
        description="Raise and track support tickets for your tenant."
        actions={
          tenant ? (
            <Button
              className="w-full sm:w-auto"
              onPress={() => void navigate({ to: '/workspace/support/new' })}
            >
              Create ticket
            </Button>
          ) : null
        }
      />
      <Panel title="Your tickets">
        {!tenant ? (
          <p className="text-sm text-[var(--admin-muted)]">
            No tenant found for your account.
          </p>
        ) : (
          <TicketList
            tickets={ticketsQuery.data ?? []}
            loading={ticketsQuery.isLoading}
            onSelect={(ticket) =>
              void navigate({
                to: '/workspace/support/$ticketId',
                params: { ticketId: ticket.id },
              })
            }
          />
        )}
      </Panel>
    </Page>
  );
}
