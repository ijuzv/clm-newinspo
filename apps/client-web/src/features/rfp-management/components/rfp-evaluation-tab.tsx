import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { formatDate, formatMoney } from '../../proposals/lib/format.js';
import {
  RecommendationBadge,
} from './rfp-badges.js';
import { DetailItem, FormSection, KpiStrip } from './procurement-ui.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';
import { ClarificationList } from './rfp-clarification-drawer.js';
import type {
  RfpLifecycleState,
  SimRole,
  SimVendor,
} from '../lib/rfp-lifecycle-sim.js';
import {
  allEvaluatorsCompleted,
  averageScore,
  canCompleteEvaluation,
  completedEvaluatorCount,
  clarificationSummary,
  EVALUATOR_ROLES,
  isEvaluatorRole,
  recommendationCount,
  reviewedCount,
  roleLabel,
  totalScore,
} from '../lib/rfp-lifecycle-sim.js';

function evaluatorVendors(state: RfpLifecycleState): SimVendor[] {
  return state.vendors.filter((vendor) => vendor.amount != null);
}

export function RfpEvaluationTab({
  state,
  role,
  onEvaluate,
  onComplete,
  onReferBack,
}: {
  state: RfpLifecycleState;
  role: SimRole;
  onEvaluate: (vendor: SimVendor) => void;
  onComplete: () => void;
  onReferBack: () => void;
}) {
  const { t } = useTranslation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detailVendorId, setDetailVendorId] = useState<string | null>(null);
  const vendors = evaluatorVendors(state);
  const mine = isEvaluatorRole(role);
  const completed = Boolean(state.progress[role]?.completed);
  const showSummary = allEvaluatorsCompleted(state);
  const required = vendors.length;
  const mineReviewed = mine ? reviewedCount(state, role) : required;
  const detailVendor = vendors.find((vendor) => vendor.id === detailVendorId) ?? null;

  return (
    <div className="space-y-5 pb-16">
      {showSummary ? (
        <FormSection title={t('rfp:sim.summary.title')}>
          <SimTable
            headers={[
              t('rfp:sim.fields.vendor'),
              t('rfp:sim.summary.average'),
              t('rfp:sim.summary.recommendations'),
              t('rfp:sim.summary.evaluators'),
              t('rfp:sim.fields.action'),
            ]}
          >
            {vendors.map((vendor) => {
              const recs = recommendationCount(state, vendor.id);
              return (
                <SimTableRow key={vendor.id}>
                  <SimTd className="font-medium">{vendor.name}</SimTd>
                  <SimTd className="tabular-nums">
                    {averageScore(state, vendor.id) ?? '—'}
                  </SimTd>
                  <SimTd>
                    {recs.count} / {recs.total}
                  </SimTd>
                  <SimTd>
                    {recs.names.length
                      ? recs.names.map(roleLabel).join(', ')
                      : '—'}
                  </SimTd>
                  <SimTd>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDetailVendorId(vendor.id)}
                    >
                      {t('rfp:sim.actions.viewDetails')}
                    </Button>
                  </SimTd>
                </SimTableRow>
              );
            })}
          </SimTable>
        </FormSection>
      ) : (
        <>
          <KpiStrip
            items={[
              {
                label: t('rfp:sim.kpis.submitted'),
                value: vendors.length,
                accent: 'sky',
              },
              {
                label: t('rfp:sim.kpis.myEvaluation'),
                value: mine ? `${mineReviewed} / ${required}` : `${completedEvaluatorCount(state)} / 4`,
                hint: mine
                  ? t('rfp:sim.kpis.completedHint')
                  : t('rfp:sim.kpis.workflowHint'),
              },
              {
                label: t('rfp:sim.kpis.evalDeadline'),
                value: '20-Aug-2026',
                accent: 'amber',
              },
            ]}
          />
          <SimTable
            headers={[
              t('rfp:sim.fields.vendor'),
              t('rfp:sim.fields.amount'),
              t('rfp:sim.fields.submitted'),
              t('rfp:sim.fields.myScore'),
              t('rfp:sim.fields.recommendation'),
              t('rfp:sim.fields.clarifications'),
              t('rfp:sim.fields.action'),
            ]}
          >
            {vendors.map((vendor) => {
              const row = mine ? state.evaluations[role]?.[vendor.id] : undefined;
              const items = state.clarifications.filter((item) => item.vendorId === vendor.id);
              const summary = clarificationSummary(items);
              return (
                <SimTableRow key={vendor.id}>
                  <SimTd className="font-medium">{vendor.name}</SimTd>
                  <SimTd className="tabular-nums">
                    {formatMoney(vendor.amount, 'USD')}
                  </SimTd>
                  <SimTd>{formatDate(vendor.submittedAt)}</SimTd>
                  <SimTd className="tabular-nums">{totalScore(row) ?? '—'}</SimTd>
                  <SimTd>
                    <RecommendationBadge value={row?.recommendation ?? null} />
                  </SimTd>
                  <SimTd>
                    {!items.length
                      ? '0'
                      : summary.open
                        ? t('rfp:sim.clarifications.openCount', { count: summary.open })
                        : t('rfp:sim.clarifications.closedCount', {
                            count: summary.closed,
                          })}
                  </SimTd>
                  <SimTd>
                    {mine ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onEvaluate(vendor)}
                      >
                        {t('rfp:sim.actions.evaluate')}
                      </Button>
                    ) : (
                      '—'
                    )}
                  </SimTd>
                </SimTableRow>
              );
            })}
          </SimTable>
        </>
      )}

      {mine && !showSummary ? (
        <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t border-brand-border bg-clm-surface/95 py-3 backdrop-blur">
          <Button variant="outline" onClick={onReferBack}>
            {t('rfp:sim.actions.referBack')}
          </Button>
          <Button
            disabled={!canCompleteEvaluation(state, role)}
            onClick={() => setConfirmOpen(true)}
          >
            {t('rfp:sim.actions.completeEvaluation')}
          </Button>
        </div>
      ) : null}

      {mine && completed ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {t('rfp:sim.workflow.completedLevel', {
            level: EVALUATOR_ROLES.indexOf(role) + 1,
          })}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('rfp:sim.workflow.completeTitle')}
        description={t('rfp:sim.workflow.completeBody')}
        confirmLabel={t('rfp:sim.actions.completeEvaluation')}
        cancelLabel={t('rfp:sim.actions.cancel')}
        onConfirm={onComplete}
      />

      <RfpSideDrawer
        open={!!detailVendor}
        onClose={() => setDetailVendorId(null)}
        size="lg"
        title={t('rfp:sim.summary.detailsTitle')}
        description={detailVendor?.name}
      >
        {detailVendor ? (
          <div className="space-y-4">
            {EVALUATOR_ROLES.map((evaluator) => {
              const row = state.evaluations[evaluator]?.[detailVendor.id];
              return (
                <div
                  key={evaluator}
                  className="rounded-xl border border-brand-border p-4"
                >
                  <p className="mb-3 text-sm font-semibold">{roleLabel(evaluator)}</p>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <DetailItem
                      label={t('rfp:sim.fields.myScore')}
                      value={totalScore(row) ?? '—'}
                    />
                    <DetailItem
                      label={t('rfp:sim.fields.recommendation')}
                      value={
                        <RecommendationBadge value={row?.recommendation ?? null} />
                      }
                    />
                    <DetailItem
                      label={t('rfp:sim.evaluate.comments')}
                      value={row?.comments || '—'}
                      fullWidth
                    />
                  </dl>
                </div>
              );
            })}
            <FormSection title={t('rfp:sim.clarifications.title')}>
              <ClarificationList
                items={state.clarifications.filter(
                  (item) => item.vendorId === detailVendor.id,
                )}
                role={role}
              />
            </FormSection>
          </div>
        ) : null}
      </RfpSideDrawer>
    </div>
  );
}
