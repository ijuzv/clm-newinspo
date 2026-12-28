import { useTranslation } from '@clm/language';
import type {
  RfpProposalAiBenefit,
  RfpProposalAiEvidence,
  RfpProposalAiReport,
} from '../api/rfp-form-api.js';
import { Card } from '../../form-builder/ui/card.js';

function sourceLine(item: RfpProposalAiEvidence): string {
  const fileName = item.fileName?.trim();
  if (fileName) {
    return item.page != null ? `${fileName}, page ${item.page}` : fileName;
  }
  const label = item.label?.trim();
  if (label) return label;
  return (item.fieldKey ?? '').replaceAll('_', ' ').trim();
}

function resultCopy(result: string): { key: string; defaultValue: string } {
  if (result === 'MET') {
    return { key: 'rfp:sim.evaluate.ai.met', defaultValue: 'Met' };
  }
  if (result === 'PARTIAL') {
    return { key: 'rfp:sim.evaluate.ai.partial', defaultValue: 'Partial' };
  }
  if (result === 'GAP') {
    return { key: 'rfp:sim.evaluate.ai.gap', defaultValue: 'Gap' };
  }
  return {
    key: 'rfp:sim.evaluate.ai.notEnough',
    defaultValue: 'Not enough information',
  };
}

function scoreTone(score: number | null | undefined): string {
  if (score == null || Number.isNaN(score)) return 'text-brand-ink/70';
  if (score >= 80) return 'text-emerald-700';
  if (score >= 50) return 'text-amber-700';
  return 'text-red-700';
}

function BenefitList({
  benefits,
}: {
  benefits: RfpProposalAiBenefit[] | undefined;
}) {
  const { t } = useTranslation();
  const rows = benefits ?? [];
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-brand-ink/55">
        {t('rfp:sim.evaluate.ai.benefits', {
          defaultValue: 'Additional benefits',
        })}
      </h3>
      <ul className="space-y-3">
        {rows.map((benefit, index) => (
          <li
            key={`${index}-${benefit.text}`}
            className="rounded-lg border border-brand-border px-3 py-2"
          >
            <p className="text-sm leading-snug">{benefit.text}</p>
            {Array.isArray(benefit.evidence) && benefit.evidence.length ? (
              <ul className="mt-1 space-y-1">
                {benefit.evidence.map((item, evidenceIndex) => {
                  const source = sourceLine(item);
                  if (!source) return null;
                  return (
                    <li
                      key={`${index}-${evidenceIndex}`}
                      className="text-xs text-brand-muted"
                    >
                      {source}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function resultClass(result: string): string {
  if (result === 'MET') return 'bg-emerald-50 text-emerald-800';
  if (result === 'PARTIAL') return 'bg-amber-50 text-amber-900';
  if (result === 'GAP') return 'bg-red-50 text-red-800';
  return 'bg-brand-hover text-brand-ink/70';
}

export function ProposalAiReport({
  report,
}: {
  report: RfpProposalAiReport | null | undefined;
}) {
  const { t } = useTranslation();
  const status = report?.status ?? null;
  console.log('[ai-report] ui', report ?? 'NO_ROW');

  return (
    <Card className="w-full min-w-0 border-brand-border shadow-md">
      <div className="px-4 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-brand-ink/55">
          {t('rfp:sim.evaluate.tabs.compliance', { defaultValue: 'Compliance' })}
        </h2>
      </div>
      <div className="space-y-4 px-4 pt-1 pb-3">
        {status === 'pending' ? (
          <p className="text-sm text-brand-muted">
            {t('rfp:sim.evaluate.ai.inProgress', {
              defaultValue: 'In progress',
            })}
          </p>
        ) : null}
        {status === 'failed' ? (
          <p className="text-sm text-brand-muted">
            {t('rfp:sim.evaluate.ai.failed', {
              defaultValue: 'The report could not be generated.',
            })}
          </p>
        ) : null}
        {!report ? (
          <p className="text-sm text-brand-muted">
            {t('rfp:sim.evaluate.ai.unavailable', {
              defaultValue: 'The report is not available yet.',
            })}
          </p>
        ) : null}
        {status === 'ready' ? (
          <>
            <ul className="space-y-3">
              {report.findings.map((finding) => (
                <li
                  key={finding.fieldKey}
                  className="rounded-lg border border-brand-border px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {finding.label || finding.fieldKey}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${resultClass(finding.result)}`}
                    >
                      {t(resultCopy(finding.result).key, {
                        defaultValue: resultCopy(finding.result).defaultValue,
                      })}
                    </span>
                  </div>
                  {finding.explanation ? (
                    <p className="mt-1 text-sm leading-snug text-foreground">
                      {finding.explanation}
                    </p>
                  ) : null}
                  {Array.isArray(finding.evidence) && finding.evidence.length ? (
                    <ul className="mt-1 space-y-1">
                      {finding.evidence.map((item, index) => {
                        const source = sourceLine(item);
                        if (!source) return null;
                        return (
                          <li
                            key={`${finding.fieldKey}-${index}`}
                            className="text-xs text-brand-muted"
                          >
                            {source}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
            {report.scorecard?.rows.length ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-brand-ink/55">
                  {t('rfp:sim.evaluate.ai.scorecard', {
                    defaultValue: 'AI scorecard',
                  })}
                </h3>
                <ul className="space-y-3">
                  {report.scorecard.rows.map((row) => (
                    <li
                      key={row.criteriaId}
                      className="rounded-lg border border-brand-border px-3 py-2"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-sm font-medium">
                          {row.criteria || row.criteriaId}
                        </span>
                        <span className="text-sm tabular-nums text-brand-ink/70">
                          <span className={scoreTone(row.score)}>
                            {t('rfp:sim.evaluate.ai.scoreOf', {
                              defaultValue: 'Score {{score}} of 100',
                              score: row.score ?? '—',
                            })}
                          </span>
                          {row.weight != null
                            ? ` · ${t('rfp:sim.evaluate.ai.weight', {
                                defaultValue: 'Weight {{weight}}',
                                weight: row.weight,
                              })}`
                            : ''}
                          {row.weightedPoints != null
                            ? ` · ${t('rfp:sim.evaluate.ai.points', {
                                defaultValue: 'Points {{points}}',
                                points: row.weightedPoints.toFixed(2),
                              })}`
                            : ''}
                        </span>
                      </div>
                      {row.explanation ? (
                        <p className="mt-1 text-sm leading-snug">
                          {row.explanation}
                        </p>
                      ) : null}
                      {Array.isArray(row.evidence) && row.evidence.length ? (
                        <ul className="mt-1 space-y-1">
                          {row.evidence.map((item, index) => {
                            const source = sourceLine(item);
                            if (!source) return null;
                            return (
                              <li
                                key={`${row.criteriaId}-${index}`}
                                className="text-xs text-brand-muted"
                              >
                                {source}
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <p className="text-sm font-semibold tabular-nums">
                  {t('rfp:sim.evaluate.total', { defaultValue: 'Total Score' })}
                  {': '}
                  {report.scorecard.total != null
                    ? report.scorecard.total.toFixed(2)
                    : '—'}
                </p>
                <BenefitList benefits={report.additionalBenefits} />
              </div>
            ) : (
              <BenefitList benefits={report.additionalBenefits} />
            )}
          </>
        ) : null}
      </div>
    </Card>
  );
}
