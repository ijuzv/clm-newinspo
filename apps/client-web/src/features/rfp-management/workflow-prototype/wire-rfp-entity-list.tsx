import { useMemo, type ReactElement } from 'react';
import {
  CheckCircleIcon,
  ClockIcon,
  EyeIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
import { Card } from '../../form-builder/ui/card.js';
import {
  ListEntityFieldCell,
  listEntityCardShell,
  listEntityPrimaryGrid4,
} from '../../../components/list-entity-card.js';
import { RfpStatusBadge } from '../components/rfp-badges.js';
import {
  ListViewResults,
  type ListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import {
  umRowIconClass,
  umRowLinkClass,
} from '../../user-management/components/shared/um-styles.js';
import type { WireListRfp } from './wire-list-data.js';

function rfpStatusRail(status: string): string {
  switch (status) {
    case 'published':
    case 'open':
      return 'border-l-sky-500';
    case 'awarded':
      return 'border-l-emerald-500';
    case 'pending_approval':
      return 'border-l-yellow-400';
    case 'under_evaluation':
      return 'border-l-violet-500';
    case 'refer_back':
      return 'border-l-amber-500';
    case 'rejected':
    case 'cancelled':
      return 'border-l-red-500';
    default:
      return 'border-l-gray-500';
  }
}

function StatusIcon({ status }: { status: string }): ReactElement {
  const className = 'h-3.5 w-3.5 shrink-0';
  if (status === 'awarded') {
    return <CheckCircleIcon className={className} aria-hidden />;
  }
  if (status === 'pending_approval' || status === 'under_evaluation') {
    return <ClockIcon className={className} aria-hidden />;
  }
  return <PencilSquareIcon className={className} aria-hidden />;
}

function WireListRow({
  item,
  onView,
}: {
  item: WireListRfp;
  onView: () => void;
}) {
  const subtitle = [item.rfpNumber, item.department].filter(Boolean).join(' · ');

  return (
    <div
      className="clm-entity-list-row cursor-pointer"
      role="button"
      tabIndex={0}
      onClick={onView}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onView();
        }
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-display text-base font-semibold text-brand-ink">
            {item.rfpName}
          </p>
          <RfpStatusBadge status={item.status} />
        </div>
        <p className="mt-0.5 truncate text-sm text-brand-ink/55">{subtitle}</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          <span className="clm-entity-list-meta">{item.category}</span>
          <span className="clm-entity-list-meta">Deadline {item.deadline}</span>
        </div>
      </div>
      <div
        className="clm-entity-list-actions"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className={umRowLinkClass}
          aria-label="View detail"
          title="View detail"
          onClick={onView}
        >
          <EyeIcon className={umRowIconClass} />
        </button>
      </div>
    </div>
  );
}

/** Matches contracts / RFP management list cards. */
function WireListCard({
  item,
  onView,
}: {
  item: WireListRfp;
  onView: () => void;
}): ReactElement {
  const rail = rfpStatusRail(item.status);

  return (
    <Card className={`${listEntityCardShell} ${rail}`}>
      <div className="flex h-full min-h-0 flex-col">
        <div
          className="flex min-h-0 flex-1 cursor-pointer flex-col gap-2 p-3 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 sm:px-4 sm:pt-3 [&_*]:cursor-pointer"
          role="link"
          tabIndex={0}
          aria-label="View detail"
          onClick={onView}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onView();
            }
          }}
        >
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <p
              className="min-w-0 truncate font-mono text-xs text-brand-muted"
              title={item.rfpNumber}
            >
              {item.rfpNumber}
            </p>
            <RfpStatusBadge status={item.status} />
          </div>

          <div className="min-h-0 flex-1">
            <div className={listEntityPrimaryGrid4}>
              <ListEntityFieldCell label="RFP Name" value={item.rfpName} />
              <ListEntityFieldCell label="Department" value={item.department} />
              <ListEntityFieldCell label="Category" value={item.category} />
              <ListEntityFieldCell label="Deadline" value={item.deadline} />
            </div>
          </div>
        </div>

        <div className="mt-auto flex shrink-0 items-center justify-between gap-2 border-t border-brand-border px-3 py-2 sm:h-10 sm:px-4 sm:py-0">
          <p className="truncate text-xs text-brand-muted">
            <span className="inline-flex items-center gap-1">
              <StatusIcon status={item.status} />
              {item.status.replace(/_/g, ' ')}
            </span>
          </p>
          <button
            type="button"
            className={umRowLinkClass}
            aria-label="View detail"
            title="View detail"
            onClick={(e) => {
              e.stopPropagation();
              onView();
            }}
          >
            <EyeIcon className={umRowIconClass} />
          </button>
        </div>
      </div>
    </Card>
  );
}

function WireListTable({
  rows,
  onView,
}: {
  rows: WireListRfp[];
  onView: (item: WireListRfp) => void;
}) {
  return (
    <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border">
      <table className="text-start text-sm">
        <thead>
          <tr>
            <th className="px-3 py-2.5">Reference</th>
            <th className="px-3 py-2.5">Title</th>
            <th className="px-3 py-2.5">Department</th>
            <th className="px-3 py-2.5">Status</th>
            <th className="px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.id}>
              <td className="px-3 py-2.5 font-mono text-xs text-brand">
                {item.rfpNumber}
              </td>
              <td className="px-3 py-2.5 font-medium text-brand-ink">
                <button
                  type="button"
                  className="cursor-pointer text-start hover:text-brand"
                  onClick={() => onView(item)}
                >
                  {item.rfpName}
                </button>
              </td>
              <td className="px-3 py-2.5 text-brand-ink/70">{item.department}</td>
              <td className="px-3 py-2.5">
                <RfpStatusBadge status={item.status} />
              </td>
              <td className="px-3 py-2.5 text-end">
                <button
                  type="button"
                  className={umRowLinkClass}
                  aria-label="View detail"
                  onClick={() => onView(item)}
                >
                  <EyeIcon className={umRowIconClass} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Contracts-style list for wireframe RFP rows (toolbar lives on the page). */
export function WireRfpEntityList({
  rows,
  onOpen,
  search,
  viewMode,
}: {
  rows: WireListRfp[];
  onOpen: (item: WireListRfp) => void;
  search: string;
  viewMode: ListViewMode;
}) {
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.rfpName.toLowerCase().includes(q) ||
        r.rfpNumber.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q),
    );
  }, [rows, search]);

  if (filtered.length === 0) {
    return <p className="text-sm text-brand-muted">No RFPs found</p>;
  }

  return (
    <ListViewResults
      mode={viewMode}
      cards={
        <section className="grid grid-cols-1 gap-3">
          {filtered.map((item) => (
            <WireListCard
              key={item.id}
              item={item}
              onView={() => onOpen(item)}
            />
          ))}
        </section>
      }
      list={
        <div className="clm-entity-list">
          {filtered.map((item) => (
            <WireListRow
              key={item.id}
              item={item}
              onView={() => onOpen(item)}
            />
          ))}
        </div>
      }
      table={<WireListTable rows={filtered} onView={onOpen} />}
    />
  );
}
