import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { formatDate, formatMoney } from '../../proposals/lib/format.js';
import { RecommendationBadge } from './rfp-badges.js';
import { DetailItem, FormSection, KpiStrip } from './procurement-ui.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';
import { ClarificationList } from './rfp-clarification-drawer.js';
import type { RfpLifecycleState, SimVendor } from '../lib/rfp-lifecycle-sim.js';
import {
  allEvaluatorsCompleted,
  averageScore,
  completedEvaluatorCount,
  EVALUATOR_ROLES,
  recommendationCount,
  roleLabel,
  totalScore,
} from '../lib/rfp-lifecycle-sim.js';

export function RfpFinalApproverTab({
  state,
  onSelect,
  onAward,
}: {
  state: RfpLifecycleState;
  onSelect: (vendorId: string) => void;
  onAward: (justification: string) => void;
}) {
  const { t } = useTranslation();
  const [viewVendorId, setViewVendorId] = useState<string | null>(null);
  const [justification, setJustification] = useState(state.awardJustification);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const ready = allEvaluatorsCompleted(state);
  const awarded = state.rfpStatus === 'awarded';
  const selected = state.vendors.find((vendor) => vendor.id === state.selectedVendorId) ?? null;
  const viewVendor = state.vendors.find((vendor) => vendor.id === viewVendorId) ?? null;

  return (
    <div className="space-y-5">
      <KpiStrip
        items={[
          {
            label: t('rfp:sim.kpis.workflowComplete'),
            value: `${completedEvaluatorCount(state)} / ${EVALUATOR_ROLES.length}`,
            accent: ready ? 'emerald' : 'amber',
          },
        ]}
      />

      {!ready ? (
        <p className="text-sm text-brand-muted">{t('rfp:sim.award.waitEvaluators')}</p>
      ) : (
        <SimTable
          headers={[
            t('rfp:sim.fields.vendor'),
            t('rfp:sim.fields.amount'),
            t('rfp:sim.summary.average'),
            t('rfp:sim.summary.recommendations'),
            t('rfp:sim.fields.action'),
          ]}
        >
          {state.vendors.map((vendor) => {
            const recs = recommendationCount(state, vendor.id);
            const isSelected = state.selectedVendorId === vendor.id;
            return (
              <SimTableRow key={vendor.id}>
                <SimTd className="font-medium">{vendor.name}</SimTd>
                <SimTd className="tabular-nums">
                  {formatMoney(vendor.amount, 'USD')}
                </SimTd>
                <SimTd className="tabular-nums">
                  {averageScore(state, vendor.id) ?? '—'}
                </SimTd>
                <SimTd>
                  {recs.count} / {recs.total}
                </SimTd>
                <SimTd>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setViewVendorId(vendor.id)}
                    >
                      {t('rfp:sim.actions.view')}
                    </Button>
                    <Button
                      size="sm"
                      variant={isSelected ? 'default' : 'outline'}
                      disabled={awarded}
                      onClick={() => onSelect(vendor.id)}
                    >
                      {t('rfp:sim.actions.select')}
                    </Button>
                  </div>
                </SimTd>
              </SimTableRow>
            );
          })}
        </SimTable>
      )}

      {selected ? (
        <FormSection title={t('rfp:sim.award.title')}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <DetailItem
              label={t('rfp:sim.award.selectedVendor')}
              value={selected.name}
            />
            <DetailItem
              label={t('rfp:sim.award.selectedProposal')}
              value={selected.proposalNumber}
            />
          </dl>
          <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-brand-ink/45">
            {t('rfp:sim.award.justification')}
          </label>
          <Textarea
            className="mt-1"
            rows={4}
            disabled={awarded}
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
          />
          {!awarded ? (
            <div className="mt-3 flex justify-end">
              <Button onClick={() => setConfirmOpen(true)}>
                {t('rfp:sim.actions.award')}
              </Button>
            </div>
          ) : (
            <p className="mt-3 text-sm font-medium text-emerald-700">
              {t('rfp:sim.award.success', { vendor: selected.name })}
            </p>
          )}
        </FormSection>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('rfp:sim.award.confirmTitle')}
        description={t('rfp:sim.award.confirmBody', {
          vendor: selected?.name ?? '',
        })}
        confirmLabel={t('rfp:sim.actions.confirmAward')}
        cancelLabel={t('rfp:sim.actions.cancel')}
        onConfirm={() => onAward(justification)}
      />

      <FinalApproverDrawer
        vendor={viewVendor}
        state={state}
        onClose={() => setViewVendorId(null)}
      />
    </div>
  );
}

function FinalApproverDrawer({
  vendor,
  state,
  onClose,
}: {
  vendor: SimVendor | null;
  state: RfpLifecycleState;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const recs = vendor ? recommendationCount(state, vendor.id) : null;
  return (
    <RfpSideDrawer
      open={!!vendor}
      onClose={onClose}
      size="lg"
      title={t('rfp:sim.award.viewTitle')}
      description={vendor?.name}
    >
      {vendor ? (
        <div className="space-y-4">
          <FormSection title={t('rfp:sim.evaluate.proposalInfo')}>
            <dl className="grid gap-4 sm:grid-cols-2">
              <DetailItem label={t('rfp:sim.fields.vendor')} value={vendor.name} />
              <DetailItem
                label={t('rfp:sim.fields.amount')}
                value={formatMoney(vendor.amount, 'USD')}
              />
              <DetailItem
                label={t('rfp:sim.fields.submitted')}
                value={formatDate(vendor.submittedAt)}
              />
              <DetailItem
                label={t('rfp:sim.fields.documents')}
                value="Technical Proposal.pdf, Commercial Proposal.pdf"
                fullWidth
              />
            </dl>
          </FormSection>
          <FormSection title={t('rfp:sim.summary.title')}>
            <div className="space-y-3">
              {EVALUATOR_ROLES.map((evaluator) => {
                const row = state.evaluations[evaluator]?.[vendor.id];
                return (
                  <div
                    key={evaluator}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-border px-3 py-2"
                  >
                    <span className="text-sm font-medium">{roleLabel(evaluator)}</span>
                    <span className="text-sm tabular-nums">
                      {t('rfp:sim.fields.myScore')}: {totalScore(row) ?? '—'}
                    </span>
                    <RecommendationBadge value={row?.recommendation ?? null} />
                  </div>
                );
              })}
              <p className="text-sm font-semibold">
                {t('rfp:sim.summary.average')}: {averageScore(state, vendor.id) ?? '—'}
              </p>
              <p className="text-sm">
                {t('rfp:sim.summary.recommendations')}: {recs?.count} / {recs?.total}
              </p>
            </div>
          </FormSection>
          <FormSection title={t('rfp:sim.clarifications.title')}>
            <ClarificationList
              items={state.clarifications.filter((item) => item.vendorId === vendor.id)}
              role="final_approver"
            />
          </FormSection>
        </div>
      ) : null}
    </RfpSideDrawer>
  );
}
