import { cn } from '../../form-builder/lib/utils.js';
import type { PulseCounts } from '../api/types.js';
import { SENTIMENT_HEALTH, SENTIMENT_PULSE } from '../lib/sentiment-tones.js';

const PULSE_KEYS = [
  'positive',
  'neutral',
  'negative',
  'needsReview',
] as const;

type PulseStripProps = {
  pulse: PulseCounts;
  labels: Record<string, string>;
  healthPercent?: {
    percent: number;
    title: string;
  };
};

export function PulseStrip({ pulse, labels, healthPercent }: PulseStripProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {PULSE_KEYS.map((key) => (
        <div
          key={key}
          className={cn(
            'flex h-20 flex-col justify-center rounded-xl border px-4 py-2',
            SENTIMENT_PULSE[key],
          )}
        >
          <p className="text-sm font-medium opacity-90">{labels[key]}</p>
          <p className="text-2xl font-bold tabular-nums">{pulse[key]}</p>
        </div>
      ))}
      {healthPercent && (
        <div
          className={cn(
            'flex h-20 flex-col justify-center rounded-xl border px-4 py-2',
            SENTIMENT_HEALTH,
          )}
        >
          <p className="text-sm font-medium opacity-90">
            {healthPercent.title}
          </p>
          <p className="text-2xl font-bold tabular-nums">
            {healthPercent.percent}%
          </p>
        </div>
      )}
    </div>
  );
}
