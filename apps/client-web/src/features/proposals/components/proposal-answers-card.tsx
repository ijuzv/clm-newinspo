import type { ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import { criteriaRows, type ProposalAnswerRow } from '../lib/proposal-answer-rows.js';

function cell(value: unknown): string {
  if (value == null || value === '') return '—';
  return String(value);
}

function lineTotal(row: Record<string, unknown>): string {
  const qty = Number(row.quantity);
  const price = Number(row.unitPrice);
  if (!Number.isFinite(qty) || !Number.isFinite(price)) return '—';
  return (qty * price).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function PricingTable({ raw }: { raw: unknown }) {
  const { t } = useTranslation();
  const rows = criteriaRows(raw);
  return (
    <div className="clm-scroll-table max-h-full">
      <table className="min-w-[40rem] text-left text-sm">
        <thead className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/45">
          <tr>
            <th className="py-1 pr-3">{t('proposals:detail.pricingItem')}</th>
            <th className="py-1 pr-3">{t('proposals:detail.pricingDescription')}</th>
            <th className="py-1 pr-3">{t('proposals:detail.pricingQty')}</th>
            <th className="py-1 pr-3">{t('proposals:detail.pricingUnitPrice')}</th>
            <th className="py-1">{t('proposals:detail.pricingTotal', { defaultValue: 'Total' })}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={cell(row.id) || String(index)} className="border-t border-brand-border">
              <td className="py-1.5 pr-3 font-medium">{cell(row.item)}</td>
              <td className="py-1.5 pr-3">{cell(row.description)}</td>
              <td className="py-1.5 pr-3">{cell(row.quantity)}</td>
              <td className="py-1.5 pr-3">{cell(row.unitPrice)}</td>
              <td className="py-1.5">{lineTotal(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EvaluationTable({ raw }: { raw: unknown }) {
  const { t } = useTranslation();
  const rows = criteriaRows(raw);
  return (
    <div className="clm-scroll-table max-h-full">
      <table className="min-w-[28rem] text-left text-sm">
        <thead className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/45">
          <tr>
            <th className="py-1 pr-3">{t('proposals:detail.evalCriteria')}</th>
            <th className="py-1 pr-3">{t('proposals:detail.pricingDescription')}</th>
            <th className="py-1 pr-3">{t('proposals:detail.evalWeight')}</th>
            <th className="py-1">{t('proposals:detail.evalScore')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={cell(row.id) || String(index)} className="border-t border-brand-border">
              <td className="py-1.5 pr-3 font-medium">
                {cell(row.criteria ?? row.item)}
              </td>
              <td className="py-1.5 pr-3">{cell(row.description)}</td>
              <td className="py-1.5 pr-3">{cell(row.weight)}</td>
              <td className="py-1.5">{cell(row.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Fact({
  label,
  children,
  wide,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'min-w-0 sm:col-span-2 lg:col-span-3' : 'min-w-0'}>
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/45">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-medium text-foreground">{children}</dd>
    </div>
  );
}

export function ProposalAnswersCard({
  title,
  rows,
  showPricingCriteria = true,
}: {
  title: string;
  rows: ProposalAnswerRow[];
  showPricingCriteria?: boolean;
}) {
  const filteredRows = rows.filter((row) => {
    if (row.type === 'pricingCriteria' && !showPricingCriteria) {
      return false;
    }
    return true;
  });

  if (filteredRows.length === 0) {
    return null;
  }

  return (
    <Card className="border-brand-border shadow-md">
      <div className="px-4 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </div>
      <div className="px-4 pt-1 pb-3">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredRows.map((row) => (
            <Fact
              key={row.key}
              label={row.label}
              wide={row.wide || row.type === 'pricingCriteria'}
            >
              {row.type === 'pricingCriteria' ? (
                <PricingTable raw={row.raw} />
              ) : row.type === 'evaluationCriteria' ? (
                <EvaluationTable raw={row.raw} />
              ) : row.type === 'richtext' && typeof row.raw === 'string' ? (
                <div
                  className="text-sm leading-relaxed font-medium text-foreground [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_h1]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:leading-tight [&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:leading-snug [&_h3]:my-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:leading-snug [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_li_p]:my-0 [&_a]:cursor-pointer [&_a]:text-primary [&_a]:underline [&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through [&_mark]:rounded-sm [&_mark]:px-0.5"
                  dangerouslySetInnerHTML={{ __html: row.raw }}
                />
              ) : (
                <span className="whitespace-pre-wrap">{row.value}</span>
              )}
            </Fact>
          ))}
        </dl>
      </div>
    </Card>
  );
}
