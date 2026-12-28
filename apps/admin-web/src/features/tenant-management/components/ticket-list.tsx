import { Spinner } from '@heroui/react';
import type { SupportTicket } from '../api/tenants-api.js';
import { StatusBadge } from './ui.js';

type Props = {
  tickets: SupportTicket[];
  loading?: boolean;
  emptyMessage?: string;
  onSelect: (ticket: SupportTicket) => void;
};

export function TicketList({
  tickets,
  loading,
  emptyMessage = 'No tickets yet.',
  onSelect,
}: Props) {
  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="sm" />
      </div>
    );
  }

  if (!tickets.length) {
    return (
      <p className="py-8 text-center text-sm text-[var(--admin-muted)]">
        {emptyMessage}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-[var(--admin-border)] rounded-xl border border-[var(--admin-border)]">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <button
            type="button"
            className="flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-[var(--admin-muted-bg,rgba(0,0,0,0.03))] sm:flex-row sm:items-center sm:justify-between"
            onClick={() => onSelect(ticket)}
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{ticket.subject}</p>
              <p className="truncate text-xs text-[var(--admin-muted)]">
                {new Date(ticket.createdAt).toLocaleString()}
              </p>
            </div>
            <StatusBadge
              status={ticket.status.toLowerCase()}
              label={ticket.status}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}
