import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { Switch } from '../../form-builder/ui/switch.js';
import { clientFetch } from '../../../lib/query.js';
import { toastSuccess } from '../../user-management/components/shared/toast-feedback.js';

type PrefRow = { channel: string; enabled: boolean };

const CHANNEL_LABEL_KEYS: Record<string, string> = {
  email: 'settings:notifChannelEmail',
  in_app: 'settings:notifChannelInApp',
  slack: 'settings:notifChannelSlack',
  sms: 'settings:notifChannelSms',
  push: 'settings:notifChannelPush',
};

export function NotificationChannelPreferences() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: () =>
      clientFetch<{ data: PrefRow[] }>('/notifications/preferences'),
  });

  const mutation = useMutation({
    mutationFn: ({ channel, enabled }: PrefRow) =>
      clientFetch(`/notifications/preferences/${channel}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notification-preferences'] });
      toastSuccess(t('settings:notifPrefsSaved'));
    },
  });

  const rows = query.data?.data ?? [];

  return (
    <div className="space-y-3">
      {query.isLoading ? (
        <p className="text-sm text-[color:var(--clm-ink-muted)]">
          {t('common:loading')}
        </p>
      ) : null}
      {rows.map((row) => (
        <div
          key={row.channel}
          className="flex items-center justify-between gap-3 rounded-lg border border-[var(--clm-surface-border)] px-3 py-2.5"
        >
          <div>
            <p className="text-sm font-medium text-[color:var(--clm-ink)]">
              {t(CHANNEL_LABEL_KEYS[row.channel] ?? row.channel)}
            </p>
            <p className="text-xs text-[color:var(--clm-ink-muted)]">
              {t('settings:notifChannelHint')}
            </p>
          </div>
          <Switch
            checked={row.enabled}
            disabled={mutation.isPending}
            onCheckedChange={(enabled) =>
              mutation.mutate({ channel: row.channel, enabled })
            }
          />
        </div>
      ))}
    </div>
  );
}
