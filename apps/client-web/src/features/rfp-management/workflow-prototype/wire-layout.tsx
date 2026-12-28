import type { ReactNode } from 'react';
import { DocumentIcon } from '@heroicons/react/24/outline';
import { Badge } from '../../form-builder/ui/badge.js';
import { Card } from '../../form-builder/ui/card.js';
import type { WireRfp, WireVendorInvite } from './types.js';
import { money } from './state.js';

/** Sticky detail header — action row only (identity lives on PageHeader). */
export function WireDetailHeader({ actions }: { actions?: ReactNode }) {
  if (!actions) return null;

  return (
    <header className="sticky top-0 z-20 -mx-1 mb-1 bg-clm-surface/95 px-1 py-2 backdrop-blur supports-[backdrop-filter]:bg-clm-surface/80">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {actions}
      </div>
    </header>
  );
}

export function WireStatusBadge({
  label,
  tone = 'default',
}: {
  label: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}) {
  const toneClass =
    tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : tone === 'warning'
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : tone === 'danger'
          ? 'border-red-200 bg-red-50 text-red-800'
          : 'border-brand-border text-brand-ink/80';

  return (
    <Badge variant="tone" className={`shrink-0 capitalize ${toneClass}`}>
      {label}
    </Badge>
  );
}

export function WireFact({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/45">
        {label}
      </dt>
      <dd
        className="mt-0.5 truncate text-sm font-medium text-foreground"
        title={value}
      >
        {value || '—'}
      </dd>
    </div>
  );
}

/** Compact overview card — mirrors ContractOverviewCard. */
export function WireOverviewCard({
  title = 'RFP overview',
  rfp,
  extra,
}: {
  title?: string;
  rfp: WireRfp;
  extra?: { label: string; value: string }[];
}) {
  return (
    <Card className="h-full border-brand-border shadow-md">
      <div className="px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </div>
      <dl className="grid grid-cols-1 gap-x-3 gap-y-2 px-3 pt-1 pb-2.5 min-[400px]:grid-cols-2 sm:grid-cols-3">
        <WireFact label="RFP name" value={rfp.name} />
        <WireFact label="Reference" value={rfp.reference} />
        <WireFact label="Requestor" value={rfp.requestorName} />
        <WireFact label="Email" value={rfp.requestorEmail} />
        <WireFact label="Department" value={rfp.department} />
        <WireFact label="Category" value={rfp.category} />
        <WireFact label="Priority" value={rfp.priority} />
        <WireFact
          label="Budget"
          value={`${money(rfp.minimumBudget, rfp.currency)} – ${money(rfp.maximumBudget, rfp.currency)}`}
        />
        <WireFact label="Deadline" value={rfp.submissionDeadline} />
        {(extra ?? []).map((item) => (
          <WireFact key={item.label} label={item.label} value={item.value} />
        ))}
      </dl>
    </Card>
  );
}

/** Documents side card — mirrors ContractAttachmentsCard. */
export function WireDocumentsCard({
  documents,
}: {
  documents: { label: string; file: string }[];
}) {
  return (
    <Card className="h-full border-brand-border shadow-md">
      <div className="px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">Documents</h2>
        <p className="text-[11px] text-brand-muted">
          {documents.length} file{documents.length === 1 ? '' : 's'}
        </p>
      </div>
      <ul className="space-y-1 px-3 pb-3">
        {documents.length === 0 ? (
          <li className="text-sm text-brand-muted">No documents</li>
        ) : (
          documents.map((d) => (
            <li
              key={d.label}
              className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2 py-1.5"
            >
              <DocumentIcon
                className="h-4 w-4 shrink-0 text-brand-ink/45"
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground">
                  {d.label}
                </p>
                <p className="truncate font-mono text-[10px] text-primary">
                  {d.file}
                </p>
              </div>
            </li>
          ))
        )}
      </ul>
    </Card>
  );
}

/** Client invites — card list matching documents side card. */
export function WireVendorsCard({ vendors }: { vendors: WireVendorInvite[] }) {
  return (
    <Card className="border-brand-border shadow-md">
      <div className="px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">Client invites</h2>
        <p className="text-[11px] text-brand-muted">
          {vendors.length} invite{vendors.length === 1 ? '' : 's'}
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-1.5 px-3 pb-3 sm:grid-cols-2 lg:grid-cols-3">
        {vendors.length === 0 ? (
          <li className="text-sm text-brand-muted">No client invites</li>
        ) : (
          vendors.map((v) => (
            <li
              key={v.inviteNo}
              className="flex min-w-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-hover/80 px-2.5 py-2"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-clm-surface text-[11px] font-semibold uppercase text-brand-ink/70 ring-1 ring-brand-border"
                aria-hidden
              >
                {v.name.slice(0, 2)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {v.name}
                </p>
                <p className="truncate font-mono text-[10px] text-primary">
                  {v.inviteNo}
                </p>
              </div>
            </li>
          ))
        )}
      </ul>
    </Card>
  );
}

/** Generic content card — same shell as ContractDetailsCard. */
export function WireSectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card className="border-brand-border shadow-md">
      <div className="px-4 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {description ? (
          <p className="mt-0.5 text-xs text-brand-muted">{description}</p>
        ) : null}
      </div>
      <div className="px-4 pt-1 pb-3">{children}</div>
    </Card>
  );
}
