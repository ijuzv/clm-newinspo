import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import type { FormDetailRfpOverview } from '../types.js';

function display(value: string | null | undefined): string {
  return value?.trim() ? value : '—';
}

function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, '');
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/45">
        {label}
      </dt>
      <dd
        className="mt-0.5 text-sm font-medium text-foreground"
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}

export function ContractRfpOverviewCard({
  overview,
}: {
  overview: FormDetailRfpOverview;
}) {
  const { t } = useTranslation();

  return (
    <Card className="border-brand-border shadow-md">
      <div className="px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">
          {t('rfp:sim.overviewTitle', { defaultValue: 'RFP Overview' })}
        </h2>
      </div>
      <dl className="grid grid-cols-1 gap-x-3 gap-y-2 px-3 pt-1 pb-2.5">
        <Fact
          label={t('rfp:fields.rfpNumber', { defaultValue: 'RFP Number' })}
          value={display(overview.rfpNumber)}
        />
        <Fact
          label={t('rfp:fields.rfpName', { defaultValue: 'RFP Name' })}
          value={display(overview.rfpName)}
        />
      </dl>
      {overview.description?.trim() ? (
        <div className="border-t border-brand-border px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/45">
            {t('rfp:fields.description', { defaultValue: 'Description' })}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
            {stripHtml(overview.description).trim()}
          </p>
        </div>
      ) : null}
    </Card>
  );
}
