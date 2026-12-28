import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from '@clm/language';
import { rfpFormApi, type RfpHistoryItem } from '../api/rfp-form-api.js';
import { formatDateTime } from '../../proposals/lib/format.js';
import {
  HistoryTimeline,
  HistoryTimelineEmpty,
} from '../../../components/history-timeline.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';

function mapEvaluationHistoryRow(row: Record<string, unknown>): RfpHistoryItem {
  return {
    id: (row.sourceId as string) || '',
    type: (row.statusOverride as string) || '',
    label: (row.Vendor as string) || (row.Department as string) || 'Unknown',
    at: (row.historyAt as string) || new Date().toISOString(),
    actorName: (row.userName as string) || null,
    actorRole: null,
    actorDepartment: (row.Department as string) || null,
    comments: null,
  };
}

export function ProposalEvaluationHistoryDrawer({
  rfpId,
  vendorId,
  open,
  onClose,
}: {
  rfpId: string;
  vendorId: string;
  open: boolean;
  onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [history, setHistory] = useState<RfpHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !rfpId || !vendorId) return;

    const loadHistory = async () => {
      setLoading(true);
      setError(null);
      try {
        const rawData = await rfpFormApi.getVendorProposalHistory(rfpId, vendorId);
        const mappedData = (rawData as Record<string, unknown>[]).map(
          mapEvaluationHistoryRow,
        );
        setHistory(mappedData);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t('rfp:errors.loadFailed', { defaultValue: 'Failed to load history' }),
        );
      } finally {
        setLoading(false);
      }
    };

    void loadHistory();
  }, [open, rfpId, vendorId, t]);

  const ordered = [...history]
    .filter((item) => item?.at)
    .sort((a, b) => (a.at || '').localeCompare(b.at || ''));

  const items = ordered.map((item) => {
    const meta: Array<{ label: string; value: string }> = [];
    if (item.actorName) {
      meta.push({
        label: t('contracts:tooltipActor', { defaultValue: 'Actor' }),
        value: item.actorName,
      });
    }
    if (item.actorRole) {
      meta.push({
        label: t('contracts:tooltipRole', { defaultValue: 'Role' }),
        value: item.actorRole,
      });
    }
    if (item.actorDepartment) {
      meta.push({
        label: t('contracts:department', { defaultValue: 'Department' }),
        value: item.actorDepartment,
      });
    }
    return {
      id: item.id,
      type: item.type || item.label,
      label: item.type || item.label,
      titleBesideBadge: item.type ? item.label : undefined,
      at: item.at,
      atDisplay: formatDateTime(item.at),
      meta,
      comments: item.comments,
    };
  });

  return (
    <RfpSideDrawer
      open={open}
      onClose={onClose}
      title={t('rfp:sim.workflow.history', { defaultValue: 'History' })}
      size="lg"
    >
      {loading ? (
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {!loading && !error && ordered.length === 0 ? (
        <HistoryTimelineEmpty
          message={t('rfp:sim.activity.empty', {
            defaultValue: 'No activity yet',
          })}
        />
      ) : null}
      {!loading && !error && ordered.length > 0 ? (
        <HistoryTimeline items={items} />
      ) : null}
    </RfpSideDrawer>
  );
}
