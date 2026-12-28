type Props = {
  value: number;
  onChange: (n: number) => void;
};

/** Shared 1–5 star control (vendor feedback + Ask AI survey). */
export function StarScoreButtons({ value, onChange }: Props) {
  return (
    <div className="mt-2 flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={`h-10 w-10 rounded-lg border text-lg transition ${
            n <= value
              ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-700 dark:bg-amber-950/35 dark:text-amber-300'
              : 'border-brand-border text-brand-ink/35'
          }`}
          onClick={() => onChange(n)}
          aria-label={`${n} stars`}
        >
          ★
        </button>
      ))}
    </div>
  );
}
