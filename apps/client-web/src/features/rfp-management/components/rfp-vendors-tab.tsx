import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { formatDate, formatMoney } from '../../proposals/lib/format.js';
import { VendorRowStatusBadge } from './rfp-badges.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';
import {
  clarificationSummary,
  vendorRowStatus,
  type RfpLifecycleState,
  type SimVendor,
} from '../lib/rfp-lifecycle-sim.js';

export function RfpVendorsTab({
  state,
  onOpenClarifications,
}: {
  state: RfpLifecycleState;
  onOpenClarifications: (vendor: SimVendor) => void;
}) {
  const { t } = useTranslation();

  return (
    <Card className="border-brand-border shadow-md">
      <div className="px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">
          {t('rfp:sim.tabs.vendors')}
        </h2>
      </div>
      <div className="px-3 pb-3">
        <SimTable
          headers={[
            t('rfp:sim.fields.vendor'),
            t('rfp:sim.fields.status'),
            t('rfp:sim.fields.amount'),
            t('rfp:sim.fields.clarifications'),
            t('rfp:sim.fields.submitted'),
            t('rfp:sim.fields.action'),
          ]}
        >
          {state.vendors.map((vendor) => {
            const items = state.clarifications.filter((row) => row.vendorId === vendor.id);
            const summary = clarificationSummary(items);
            const status = vendorRowStatus(vendor);
            const hideProposal =
              status === 'not_invited' ||
              (status === 'declined' && state.rfpStatus !== 'awarded');
            return (
              <SimTableRow key={vendor.id}>
                <SimTd className="font-medium">{vendor.name}</SimTd>
                <SimTd>
                  <VendorRowStatusBadge status={status} />
                </SimTd>
                <SimTd className="tabular-nums">
                  {hideProposal ? '—' : formatMoney(vendor.amount, 'USD')}
                </SimTd>
                <SimTd>
                  {hideProposal || !items.length ? (
                    '—'
                  ) : (
                    <button
                      type="button"
                      className="text-sm font-medium text-primary hover:underline"
                      onClick={() => onOpenClarifications(vendor)}
                    >
                      {summary.open
                        ? t('rfp:sim.clarifications.openCount', { count: summary.open })
                        : t('rfp:sim.clarifications.closedCount', {
                            count: summary.closed,
                          })}
                    </button>
                  )}
                </SimTd>
                <SimTd>{hideProposal ? '—' : formatDate(vendor.submittedAt)}</SimTd>
                <SimTd>
                  {items.length ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenClarifications(vendor)}
                    >
                      {t('rfp:sim.actions.view')}
                    </Button>
                  ) : (
                    '—'
                  )}
                </SimTd>
              </SimTableRow>
            );
          })}
        </SimTable>
      </div>
    </Card>
  );
}
