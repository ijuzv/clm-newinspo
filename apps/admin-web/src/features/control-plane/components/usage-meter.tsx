export function UsageMeter({
  label,
  used,
  max,
  unit,
  warnAt = 0.85,
}: {
  label: string;
  used: number;
  max: number;
  unit?: string;
  warnAt?: number;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const tone =
    pct >= 95 ? 'is-critical' : pct >= warnAt * 100 ? 'is-warn' : '';

  return (
    <div className="cp-meter">
      <div className="cp-meter-head">
        <span className="cp-meter-label">{label}</span>
        <span className="cp-meter-value">
          {used.toLocaleString()}
          {unit ? ` ${unit}` : ''}
          <span className="cp-meter-cap">
            {' '}
            / {max.toLocaleString()}
            {unit ? ` ${unit}` : ''}
          </span>
          <span className="cp-meter-pct"> ({pct}%)</span>
        </span>
      </div>
      <div className="cp-meter-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`cp-meter-fill ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
