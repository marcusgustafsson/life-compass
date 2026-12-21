import type { Assessment } from '@kompass/contracts/planning';
import css from '../visuals/visuals.module.css';
import { wheelMessages as m } from './messages';
export function AssessmentRadar({
  current,
  previous,
}: {
  current: Assessment;
  previous?: Assessment | undefined;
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
    previous?.entries.find((p) => p.areaId === e.areaId),
  );
  return (
    <figure className={css.figure}>
      <svg viewBox="0 0 320 320" role="img" aria-label={m.radial}>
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
        {previous && before.every(Boolean) && (
          <polygon
            points={polygon(before.map((e) => e!.satisfaction))}
            className={css.previous}
          />
        )}
        <polygon
          points={polygon(rows.map((e) => e.satisfaction))}
          className={css.area}
        />
        {before.map(
          (e, i) =>
            e && (
              <circle
                key={e.areaId}
                cx={point(i, e.satisfaction)[0]}
                cy={point(i, e.satisfaction)[1]}
                r="4"
                className={css.previous}
              />
            ),
        )}
        {rows.map((e, i) => (
          <circle
            key={e.areaId}
            cx={point(i, e.satisfaction)[0]}
            cy={point(i, e.satisfaction)[1]}
            r="4"
            className={css.dot}
          />
        ))}
      </svg>
      <figcaption>
        <div className={css.legend}>
          <span>
            {m.current} · {current.assessedOn}
          </span>
          {previous && (
            <span>
              {m.previous} · {previous.assessedOn}
            </span>
          )}
        </div>
        <p>{m.radialHint}</p>
      </figcaption>
    </figure>
  );
}
