import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import type { RfpDetailCriteria } from '../api/rfp-form-api.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';

/** Evaluation criteria table from GET /rfp/:id/detail `evaluationCriteria`. */
export function RfpEvaluationCriteriaTable({
  rows,
}: {
  rows: RfpDetailCriteria[];
}) {
  const { t } = useTranslation();
  if (!rows.length) return null;

  return (
    <Card className="border-brand-border shadow-md">
      <div className="px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-brand-ink/55">
          {t('rfp:sim.sections.criteria')}
        </h2>
      </div>
      <div className="px-3 pb-3">
        <SimTable
          headers={[
            t('rfp:detail.criteriaName', { defaultValue: 'Criteria' }),
            t('rfp:detail.criteriaDescription', {
              defaultValue: 'Description',
            }),
            t('rfp:detail.criteriaWeight', { defaultValue: 'Weight %' }),
            t('rfp:detail.criteriaScore', { defaultValue: 'Max score' }),
          ]}
        >
          {rows.map((row) => (
            <SimTableRow key={row.id}>
              <SimTd className="font-medium">{row.criteria ?? '—'}</SimTd>
              <SimTd className="text-brand-ink/70">
                {row.description ?? '—'}
              </SimTd>
              <SimTd className="tabular-nums">{row.weight ?? '—'}</SimTd>
              <SimTd className="tabular-nums">{row.score ?? '—'}</SimTd>
            </SimTableRow>
          ))}
        </SimTable>
      </div>
    </Card>
  );
}
