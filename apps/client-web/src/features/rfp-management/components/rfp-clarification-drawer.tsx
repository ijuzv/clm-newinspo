import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { formatDate } from '../../proposals/lib/format.js';
import {
  ClarificationStatusBadge,
} from './rfp-badges.js';
import { DetailItem, FormSection } from './procurement-ui.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';
import type {
  SimClarification,
  SimRole,
  SimVendor,
} from '../lib/rfp-lifecycle-sim.js';
import { useState } from 'react';

function directionLabel(
  t: (key: string, opts?: { defaultValue?: string }) => string,
  direction: SimClarification['direction'],
) {
  return t(`rfp:sim.direction.${direction}`, {
    defaultValue: direction.replace(/_/g, ' '),
  });
}

export function ClarificationList({
  items,
  role,
  onRespond,
}: {
  items: SimClarification[];
  role: SimRole;
  onRespond?: (id: string, response: string) => void;
}) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const canRespond = role === 'rfp_owner' || role.startsWith('evaluator_');

  if (!items.length) {
    return (
      <p className="text-sm text-brand-muted">
        {t('rfp:sim.clarifications.empty', { defaultValue: 'No clarifications.' })}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item) => (
        <div
          key={item.id}
          className="rounded-xl border border-brand-border bg-clm-surface p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">{item.subject}</p>
            <ClarificationStatusBadge status={item.status} />
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailItem
              label={t('rfp:sim.clarifications.askedBy')}
              value={item.askedBy}
            />
            <DetailItem
              label={t('rfp:sim.clarifications.askedAt')}
              value={formatDate(item.askedAt)}
            />
            <DetailItem
              label={t('rfp:sim.clarifications.direction')}
              value={directionLabel(t, item.direction)}
              fullWidth
            />
            <DetailItem
              label={t('rfp:sim.clarifications.question')}
              value={<span className="whitespace-pre-wrap">“{item.question}”</span>}
              fullWidth
            />
            <DetailItem
              label={t('rfp:sim.clarifications.response')}
              value={
                item.response ? (
                  <span className="whitespace-pre-wrap">“{item.response}”</span>
                ) : (
                  t('rfp:sim.clarifications.awaiting')
                )
              }
              fullWidth
            />
            {item.respondedAt ? (
              <DetailItem
                label={t('rfp:sim.clarifications.respondedAt')}
                value={formatDate(item.respondedAt)}
              />
            ) : null}
          </dl>
          {canRespond && item.status === 'open' && onRespond ? (
            <div className="mt-3 space-y-2">
              <Textarea
                rows={3}
                value={drafts[item.id] ?? ''}
                onChange={(e) =>
                  setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                }
                placeholder={t('rfp:sim.clarifications.replyPlaceholder')}
              />
              <Button
                size="sm"
                onClick={() => {
                  onRespond(item.id, drafts[item.id] ?? '');
                  setDrafts((prev) => ({ ...prev, [item.id]: '' }));
                }}
              >
                {t('rfp:sim.clarifications.reply')}
              </Button>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function ClarificationDrawer({
  vendor,
  items,
  role,
  open,
  onClose,
  onRespond,
}: {
  vendor: SimVendor | null;
  items: SimClarification[];
  role: SimRole;
  open: boolean;
  onClose: () => void;
  onRespond: (id: string, response: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <RfpSideDrawer
      open={open}
      onClose={onClose}
      size="lg"
      title={t('rfp:sim.clarifications.title')}
      description={vendor?.name}
    >
      {vendor ? (
        <FormSection title={vendor.name}>
          <ClarificationList items={items} role={role} onRespond={onRespond} />
        </FormSection>
      ) : null}
    </RfpSideDrawer>
  );
}
