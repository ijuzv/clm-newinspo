import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from '@clm/language';
import { rfpFormApi, type RfpHistoryItem } from '../api/rfp-form-api.js';
import { formatDateTime } from '../../proposals/lib/format.js';
import {
  HistoryTimeline,
  HistoryTimelineEmpty,
} from '../../../components/history-timeline.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';

export function RfpHistoryDrawer({
  rfpId,
  open,
  onClose,
}: {
  rfpId: string;
  open: boolean;
  onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [history, setHistory] = useState<RfpHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !rfpId) return;

    const loadHistory = async () => {
      setLoading(true);
      setError(null);
      try {
        setHistory(await rfpFormApi.getHistory(rfpId));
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
  }, [open, rfpId, t]);

  const ordered = [...history].sort((a, b) => a.at.localeCompare(b.at));
  const items = ordered.map((item) => {
    const meta: Array<{ label: string; value: string }> = [];
    if (item.actorName) {
      meta.push({ label: t('contracts:tooltipActor'), value: item.actorName });
    }
    if (item.actorRole) {
      meta.push({ label: t('contracts:tooltipRole'), value: item.actorRole });
    }
    if (item.actorDepartment) {
      meta.push({
        label: t('contracts:department'),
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
      title={t('rfp:sim.workflow.history')}
      size="lg"
    >
      {loading ? (
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {!loading && !error && ordered.length === 0 ? (
        <HistoryTimelineEmpty message={t('rfp:sim.activity.empty')} />
      ) : null}
      {!loading && !error && ordered.length > 0 ? (
        <HistoryTimeline items={items} />
      ) : null}
    </RfpSideDrawer>
  );
}
