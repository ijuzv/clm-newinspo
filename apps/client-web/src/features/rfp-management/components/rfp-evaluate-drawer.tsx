import { useEffect, useState } from 'react';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { fieldChromeClass } from '../../../lib/field-styles.js';
import { Button } from '../../form-builder/ui/button.js';
import { Label } from '../../form-builder/ui/label.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { formatDate, formatMoney } from '../../proposals/lib/format.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import {
  ClarificationList,
} from './rfp-clarification-drawer.js';
import { DetailItem, FormSection } from './procurement-ui.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';
import type {
  RfpLifecycleState,
  SimClarification,
  SimEvaluation,
  SimRecommendation,
  SimRole,
  SimVendor,
} from '../lib/rfp-lifecycle-sim.js';
import {
  totalScore,
  weightedScore,
} from '../lib/rfp-lifecycle-sim.js';

const DRAWER_TABS = ['proposal', 'documents', 'clarifications', 'evaluation'] as const;
type DrawerTab = (typeof DRAWER_TABS)[number];
type PendingAction = 'recommend' | 'do_not_recommend' | 'ask';

export function EvaluateProposalDrawer({
  open,
  vendor,
  evaluation,
  clarifications,
  role,
  locked,
  criteria,
  onClose,
  onChange,
  onRespondClarification,
  onAskClarification,
}: {
  open: boolean;
  vendor: SimVendor | null;
  evaluation: SimEvaluation | undefined;
  clarifications: SimClarification[];
  role: SimRole;
  locked: boolean;
  criteria: RfpLifecycleState['criteria'];
  onClose: () => void;
  onChange: (patch: Partial<SimEvaluation>) => void;
  onRespondClarification: (id: string, response: string) => void;
  onAskClarification: (input: {
    subject: string;
    question: string;
    attachmentName?: string | null;
  }) => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<DrawerTab>('evaluation');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const total = totalScore(evaluation, criteria);

  useEffect(() => {
    if (open) return;
    setPending(null);
    setCommentDraft('');
  }, [open]);

  const confirmCopy =
    pending === 'do_not_recommend'
      ? {
          title: t('rfp:sim.evaluate.confirmDoNotRecommendTitle'),
          body: t('rfp:sim.evaluate.confirmDoNotRecommendBody'),
          warning: t('rfp:sim.evaluate.confirmDoNotRecommendWarning'),
          variant: 'destructive' as const,
        }
      : pending === 'ask'
        ? {
            title: t('rfp:sim.evaluate.confirmAskTitle'),
            body: t('rfp:sim.evaluate.confirmAskBody'),
            warning: t('rfp:sim.evaluate.confirmAskWarning'),
            variant: 'default' as const,
          }
        : {
            title: t('rfp:sim.evaluate.confirmRecommendTitle'),
            body: t('rfp:sim.evaluate.confirmRecommendBody'),
            warning: t('rfp:sim.evaluate.confirmRecommendWarning'),
            variant: 'default' as const,
          };

  function submitPending() {
    const comments = commentDraft.trim();
    if (!comments || !pending) return;
    if (pending === 'ask') {
      onAskClarification({
        subject: t('rfp:sim.evaluate.askClarification'),
        question: comments,
      });
      setTab('clarifications');
    } else {
      onChange({ recommendation: pending as SimRecommendation, comments });
    }
    setPending(null);
    setCommentDraft('');
  }

  return (
    <>
      <RfpSideDrawer
        open={open}
        onClose={() => {
          if (pending) {
            setPending(null);
            setCommentDraft('');
            return;
          }
          onClose();
        }}
        size="lg"
        title={t('rfp:sim.evaluate.title')}
        description={vendor?.name}
      >
        {vendor ? (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                variant={
                  evaluation?.recommendation === 'recommend' ? 'success' : 'outline'
                }
                disabled={locked}
                onClick={() => {
                  setCommentDraft(evaluation?.comments ?? '');
                  setPending('recommend');
                }}
              >
                {t('rfp:sim.recommendation.recommend')}
              </Button>
              <Button
                size="sm"
                variant={
                  evaluation?.recommendation === 'do_not_recommend'
                    ? 'destructive'
                    : 'outline'
                }
                disabled={locked}
                onClick={() => {
                  setCommentDraft(evaluation?.comments ?? '');
                  setPending('do_not_recommend');
                }}
              >
                {t('rfp:sim.recommendation.do_not_recommend')}
              </Button>
              <Button
                size="sm"
                variant="warning"
                disabled={locked}
                onClick={() => {
                  setCommentDraft('');
                  setPending('ask');
                }}
              >
                {t('rfp:sim.evaluate.askClarification')}
              </Button>
            </div>

            <FormSection title={t('rfp:sim.evaluate.proposalInfo')}>
              <dl className="grid gap-4 sm:grid-cols-2">
                <DetailItem label={t('rfp:sim.fields.vendor')} value={vendor.name} />
                <DetailItem
                  label={t('rfp:sim.fields.proposalNumber')}
                  value={vendor.proposalNumber}
                />
                <DetailItem
                  label={t('rfp:sim.fields.amount')}
                  value={formatMoney(vendor.amount, 'USD')}
                />
                <DetailItem
                  label={t('rfp:sim.fields.submitted')}
                  value={formatDate(vendor.submittedAt)}
                />
              </dl>
            </FormSection>

            <SegmentTabs
              aria-label={t('rfp:sim.evaluate.sections')}
              value={tab}
              onChange={setTab}
              items={DRAWER_TABS.map((id) => ({
                id,
                label: t(`rfp:sim.evaluate.tabs.${id}`),
              }))}
            />

            {tab === 'proposal' ? (
              <p className="text-sm leading-relaxed text-brand-ink/80">
                {t('rfp:sim.evaluate.proposalSummary', { vendor: vendor.name })}
              </p>
            ) : null}

            {tab === 'documents' ? (
              <ul className="space-y-2 text-sm">
                {['Technical Proposal.pdf', 'Commercial Proposal.pdf', 'Compliance Matrix.xlsx'].map(
                  (name) => (
                    <li
                      key={name}
                      className="rounded-lg border border-brand-border bg-brand-hover px-3 py-2"
                    >
                      {name}
                    </li>
                  ),
                )}
              </ul>
            ) : null}

            {tab === 'clarifications' ? (
              <ClarificationList
                items={clarifications}
                role={role}
                onRespond={locked ? undefined : onRespondClarification}
              />
            ) : null}

            {tab === 'evaluation' ? (
              <div className="space-y-4">
                <SimTable
                  headers={[
                    t('rfp:sim.evaluate.criteria'),
                    t('rfp:sim.evaluate.weight'),
                    t('rfp:sim.evaluate.score'),
                    t('rfp:sim.evaluate.weighted'),
                  ]}
                >
                  {criteria.map((criterion) => {
                    const score = evaluation?.scores[criterion.id] ?? null;
                    const weighted = weightedScore(score, criterion.weight);
                    return (
                      <SimTableRow key={criterion.id}>
                        <SimTd>{criterion.label}</SimTd>
                        <SimTd>{criterion.weight}%</SimTd>
                        <SimTd>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={locked}
                            className={`h-8 w-20 rounded-md border border-brand-border bg-clm-surface px-2 text-sm outline-none ${fieldChromeClass}`}
                            value={score ?? ''}
                            onChange={(e) => {
                              const next = e.target.value === '' ? null : Number(e.target.value);
                              onChange({
                                scores: {
                                  ...evaluation?.scores,
                                  [criterion.id]:
                                    next == null || Number.isNaN(next)
                                      ? null
                                      : Math.min(100, Math.max(0, next)),
                                },
                              });
                            }}
                          />
                        </SimTd>
                        <SimTd className="tabular-nums">
                          {weighted == null ? '—' : weighted}
                        </SimTd>
                      </SimTableRow>
                    );
                  })}
                </SimTable>
                <p className="text-sm font-semibold">
                  {t('rfp:sim.evaluate.total')}:{' '}
                  <span className="tabular-nums">{total ?? '—'}</span>
                </p>
                {evaluation?.comments ? (
                  <p className="text-sm text-brand-ink/80">{evaluation.comments}</p>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setHistoryOpen((openNow) => !openNow)}
                >
                  {t('rfp:sim.evaluate.viewClarifications')}
                </Button>
                {historyOpen ? (
                  <ClarificationList items={clarifications} role={role} />
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </RfpSideDrawer>

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setPending(null);
            setCommentDraft('');
          }
        }}
        title={confirmCopy.title}
        description={confirmCopy.body}
        warning={confirmCopy.warning}
        confirmLabel={t('rfp:sim.evaluate.submitClarification')}
        cancelLabel={t('rfp:sim.actions.cancel')}
        variant={confirmCopy.variant}
        confirmDisabled={!commentDraft.trim()}
        onConfirm={submitPending}
      >
        <div className="space-y-1.5">
          <Label htmlFor="eval-action-comments">
            {t('rfp:sim.evaluate.comments')}
          </Label>
          <Textarea
            id="eval-action-comments"
            rows={4}
            value={commentDraft}
            onChange={(e) => setCommentDraft(e.target.value)}
            placeholder={t('rfp:sim.evaluate.commentsPlaceholder')}
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
