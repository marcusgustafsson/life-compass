import css from './visuals.module.css';
export function ProgressRing({
  percent,
  label,
}: {
  percent: number | null;
  label: string;
}) {
  const text = percent === null ? '—' : percent.toLocaleString('sv-SE') + ' %';
  return (
    <span className={css.ring} role="img" aria-label={label + ': ' + text}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className={css.track} cx="50" cy="50" r="43" />
        {percent !== null && percent > 0 && (
          <circle
            className={css.stroke}
            cx="50"
            cy="50"
            r="43"
            pathLength="100"
            strokeDasharray={`${percent ?? 0} 100`}
            transform="rotate(-90 50 50)"
          />
        )}
      </svg>
      <span>{text}</span>
    </span>
  );
}
