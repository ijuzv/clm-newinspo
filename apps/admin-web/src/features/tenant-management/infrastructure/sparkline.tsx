import type { InfraHealthTone } from './types.js';

type Props = {
  points: number[];
  tone?: InfraHealthTone;
  height?: number;
  fill?: boolean;
};

function toneColor(tone: InfraHealthTone = 'healthy') {
  if (tone === 'critical') return 'oklch(0.55 0.18 25)';
  if (tone === 'warning') return 'oklch(0.62 0.14 75)';
  return 'oklch(0.52 0.12 250)';
}

export function Sparkline({ points, tone = 'healthy', height = 48, fill = true }: Props) {
  if (points.length < 2) return null;

  const width = 200;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const pad = 4;

  const coords = points.map((p, i) => {
    const x = pad + (i / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((p - min) / range) * (height - pad * 2);
    return { x, y };
  });

  const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords.at(-1)!.x.toFixed(1)},${height - pad} L${coords[0]!.x.toFixed(1)},${height - pad} Z`;
  const color = toneColor(tone);

  return (
    <svg
      className="infra-sparkline"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden
    >
      {fill ? (
        <path d={area} fill={color} fillOpacity={0.12} stroke="none" />
      ) : null}
      <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function InfraBarChart({
  items,
}: {
  items: { label: string; pct: number }[];
}) {
  return (
    <div className="infra-bar-chart">
      {items.map((item) => (
        <div key={item.label} className="infra-bar-row">
          <span className="infra-bar-label">{item.label}</span>
          <div className="infra-bar-track">
            <div className="infra-bar-fill" style={{ width: `${item.pct}%` }} />
          </div>
          <span className="infra-bar-pct">{item.pct}%</span>
        </div>
      ))}
    </div>
  );
}
