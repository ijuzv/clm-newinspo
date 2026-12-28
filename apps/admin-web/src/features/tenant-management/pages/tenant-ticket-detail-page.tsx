import { Link, useParams, useSearch } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { IconChevronLeft, Spinner } from '@heroui/react';
import { fetchTicket } from '../api/tenants-api.js';
import { TicketDetailBody } from '../components/ticket-detail-body.js';
import { Page, PageHeader } from '../components/ui.js';
import { ErrorPage } from '../../../components/ui/index.js';

export function TenantTicketDetailPage() {
  const { slug, ticketId } = useParams({ strict: false }) as {
    slug: string;
    ticketId: string;
  };
  const search = useSearch({ strict: false }) as { from?: 'mine' };
  const fromMine = search.from === 'mine';

  const query = useQuery({
    queryKey: ['ticket', ticketId],
    queryFn: () => fetchTicket(ticketId),
  });

  const ticketsBack = (
    <Link
      to="/tenants/$slug"
      params={{ slug }}
      search={{ tab: 'tickets', ...(fromMine ? { sub: 'mine' as const } : {}) }}
      className="ui-back-link"
      aria-label="Tickets"
    >
      <IconChevronLeft
        width={16}
        height={16}
        className="ui-back-link-icon"
        aria-hidden
      />
      <span>Tickets</span>
    </Link>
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

  if (query.isError || !query.data) {
    return (
      <Page narrow>
        <ErrorPage
          error={query.error}
          status={404}
          title="Ticket not found"
          backTo={`/tenants/${slug}`}
          backLabel="Tickets"
          onRetry={() => void query.refetch()}
        />
      </Page>
    );
  }

  const ticket = query.data;

  return (
    <Page narrow>
      <PageHeader
        back={ticketsBack}
        title={ticket.subject}
        description="Ticket detail"
      />
      <TicketDetailBody ticket={ticket} fromMine={fromMine} />
    </Page>
  );
}
