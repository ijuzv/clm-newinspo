import type { TenantAlarmStatus } from '../api/monitoring-api.js';

export function HealthBanner({
  status,
  alarms,
}: {
  status: 'healthy' | 'degraded' | 'critical';
  alarms: TenantAlarmStatus[];
}) {
  const activeAlarms = alarms.filter((a) => a.stateValue === 'ALARM');

  const statusConfig = {
    healthy: {
      bg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400',
      dot: 'bg-emerald-500',
      label: 'All Systems Operational',
    },
    degraded: {
      bg: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400',
      dot: 'bg-amber-500',
      label: 'Degraded Performance / Warning Alarms',
    },
    critical: {
      bg: 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400',
      dot: 'bg-rose-500',
      label: 'Critical Alarms Active',
    },
  }[status];

  return (
    <div
      className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${statusConfig.bg}`}
    >
      <div className="flex items-center gap-3">
        <span className="relative flex h-3 w-3">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${statusConfig.dot}`}
          />
          <span
            className={`relative inline-flex rounded-full h-3 w-3 ${statusConfig.dot}`}
          />
        </span>
        <div>
          <h4 className="font-semibold text-sm">{statusConfig.label}</h4>
          <p className="text-xs opacity-80">
            {activeAlarms.length === 0
              ? 'No active alarms detected for this tenant infrastructure stack.'
              : `${activeAlarms.length} alarm(s) triggered in CloudWatch.`}
          </p>
        </div>
      </div>

      {activeAlarms.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {activeAlarms.map((a) => (
            <span
              key={a.alarmName}
              className="px-2.5 py-1 text-xs rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300 font-mono font-medium"
              title={a.stateReason}
            >
              {a.alarmName}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
