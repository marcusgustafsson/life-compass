import type { Assessment } from '@kompass/contracts/planning';
import css from '../visuals/visuals.module.css';
import { wheelMessages as m } from './messages';
export type Dimension = 'satisfaction' | 'importance' | 'target';
type Series = {
  assessedOn: string;
  entries: Pick<Assessment['entries'][number], 'areaId' | Dimension>[];
};
export function AssessmentRadar({
  current,
  previous,
  labels,
  dimension = 'satisfaction',
  overlay,
}: {
  current: Series;
  dimension?: Dimension;
  overlay?: Dimension | undefined;
  previous?: Series | undefined;
  labels?: [string, string];
}) {
  const rows = current.entries,
    n = rows.length;
  if (n < 3 || n > 12) return null;
  const point = (i: number, value: number) => {
    const a = (i * 2 * Math.PI) / n - Math.PI / 2;
    return [
      160 + Math.cos(a) * value * 11,
      160 + Math.sin(a) * value * 11,
    ] as const;
  };
  const polygon = (values: number[]) =>
    values.map((v, i) => point(i, v).join(',')).join(' ');
  const before = rows.map((e) =>
    overlay
      ? e[overlay]
      : previous?.entries.find((p) => p.areaId === e.areaId)?.[dimension],
  );
  const values = rows.map((e) => e[dimension]);
  const complete = (
    series: (number | null | undefined)[],
  ): series is number[] => series.every((v) => v != null);
  const title = overlay
    ? m.modes[dimension] + ' + ' + m.modes[overlay]
    : m.modes[dimension];
  return (
    <figure className={css.figure}>
      <svg viewBox="0 0 320 320" role="img" aria-label={m.radarTitle(title)}>
        {[2, 4, 6, 8, 10].map((v) => (
          <polygon
            key={v}
            points={polygon(rows.map(() => v))}
            className={css.gridline}
          />
        ))}
        {rows.map((e, i) => (
          <g key={e.areaId}>
            <line
              x1="160"
              y1="160"
              x2={point(i, 10)[0]}
              y2={point(i, 10)[1]}
              className={css.gridline}
            />
            <text
              x={point(i, 12)[0]}
              y={point(i, 12)[1] + 4}
              textAnchor="middle"
              className={css.label}
            >
              {i + 1}
            </text>
          </g>
        ))}
        {complete(before) && (
          <polygon points={polygon(before)} className={css.previous} />
        )}
        {complete(values) && (
          <polygon points={polygon(values)} className={css.area} />
        )}
        {before.map(
          (v, i) =>
            v != null && (
              <circle
                key={rows[i]!.areaId}
                cx={point(i, v)[0]}
                cy={point(i, v)[1]}
                r="6"
                className={css.previous}
              />
            ),
        )}
        {values.map(
          (v, i) =>
            v != null && (
              <circle
                key={rows[i]!.areaId}
                cx={point(i, v)[0]}
                cy={point(i, v)[1]}
                r="4"
                className={css.dot}
              />
            ),
        )}
      </svg>
      <figcaption>
        <div className={css.legend}>
          <span>
            {labels?.[0] ?? m.modes[dimension]} · {current.assessedOn}
          </span>
          {overlay ? (
            <span>{m.modes[overlay]}</span>
          ) : (
            previous && (
              <span>
                {labels?.[1] ?? m.previous} · {previous.assessedOn}
              </span>
            )
          )}
        </div>
        <p>{m.radialHint}</p>
      </figcaption>
    </figure>
  );
}
