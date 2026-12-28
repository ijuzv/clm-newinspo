import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  fetchTenantTickets,
  type TicketListFilter,
} from '../api/tenants-api.js';
import { TicketList } from './ticket-list.js';
import { Tab } from '../../../components/ui/index.js';
import { usePermissions } from '../../../lib/profile/store.js';

type SubTab = TicketListFilter;

const SUB_TABS: { id: SubTab; label: string }[] = [
  { id: 'all', label: 'All tickets' },
  { id: 'mine', label: 'My tickets' },
  { id: 'escalated', label: 'Escalated' },
];

function defaultSub(isAdmin: boolean, sub?: string): SubTab {
  if (sub === 'all' || sub === 'mine' || sub === 'escalated') return sub;
  return isAdmin ? 'escalated' : 'all';
}

/** Tickets tab content: All | My | Escalated + list (opens detail route). */
export function TenantTicketsPanel({
  tenantId,
  slug,
  sub: subFromSearch,
  onSubChange,
}: {
  tenantId: string;
  slug: string;
  sub?: string;
  onSubChange?: (sub: SubTab) => void;
}) {
  const navigate = useNavigate();
  const { isAdmin } = usePermissions();
  const [localSub, setLocalSub] = useState<SubTab>(() =>
    defaultSub(isAdmin, subFromSearch),
  );
  const sub = onSubChange ? defaultSub(isAdmin, subFromSearch) : localSub;
  const tabItems = useMemo(() => SUB_TABS, []);

  const ticketsQuery = useQuery({
    queryKey: ['tenant-tickets', tenantId, sub],
    queryFn: () => fetchTenantTickets(tenantId, sub),
  });

  function setSub(id: SubTab) {
    if (onSubChange) onSubChange(id);
    else setLocalSub(id);
  }

  return (
    <div className="space-y-4">
      <Tab
        aria-label="Ticket filters"
        className="flex-wrap"
        value={sub}
        items={tabItems}
        onChange={setSub}
      />
      <TicketList
        tickets={ticketsQuery.data ?? []}
        loading={ticketsQuery.isLoading}
        emptyMessage={
          sub === 'mine'
            ? 'No claimed tickets.'
            : sub === 'escalated'
              ? 'No escalated tickets.'
              : 'No tickets yet.'
        }
        onSelect={(ticket) =>
          void navigate({
            to: '/tenants/$slug/tickets/$ticketId',
            params: { slug, ticketId: ticket.id },
            search: sub === 'mine' ? { from: 'mine' } : {},
          })
        }
      />
    </div>
  );
}
