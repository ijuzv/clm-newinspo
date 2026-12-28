import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import { formatDate } from '../../proposals/lib/format.js';
import { formatEnum } from '../lib/format-field-value.js';
import type { RfpLinkedContractSubmission } from '../api/rfp-form-api.js';

function display(value: string | null | undefined): string {
  return value?.trim() ? value : '—';
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/55">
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

export function RfpLinkedContractCard({
  contract,
  embedded = false,
}: {
  contract: RfpLinkedContractSubmission;
  /** Render inside a shared proposals + contract card. */
  embedded?: boolean;
}) {
  const { t } = useTranslation();

  const body = (
    <>
      <div className="px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-brand-ink/55">
          {t('contracts:contractDetails')}
        </h2>
      </div>
      <dl className="grid grid-cols-1 gap-x-3 gap-y-2 px-3 pb-3 pt-1 min-[400px]:grid-cols-2">
        <Fact
          label={t('contracts:contractName')}
          value={display(contract.title)}
        />
        <Fact
          label={t('contracts:value')}
          value={display(contract.contractValue)}
        />
        <Fact
          label={t('contracts:status')}
          value={formatEnum(contract.status)}
        />
        <Fact
          label={t('contracts:vendor')}
          value={display(contract.vendorName ?? contract.vendorCode)}
        />
        <Fact
          label={t('contracts:department')}
          value={display(contract.departmentName ?? contract.departmentCode)}
        />
        <Fact
          label={t('contracts:contractStartDate')}
          value={display(
            contract.contractStartDate
              ? formatDate(contract.contractStartDate)
              : null,
          )}
        />
        <Fact
          label={t('contracts:contractEndDate')}
          value={display(
            contract.contractEndDate
              ? formatDate(contract.contractEndDate)
              : null,
          )}
        />
      </dl>
    </>
  );

  if (embedded) {
    return (
      <div className="min-w-0 border-t border-brand-border lg:border-t-0">
        {body}
      </div>
    );
  }

  return (
    <Card className="min-w-0 self-start border-brand-border shadow-md">
      {body}
    </Card>
  );
}
