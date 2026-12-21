import {
  historySeries,
  type HistoryRow,
  type HistoryPoint,
} from './history-series';
import { money } from './view';
import css from '../visuals/visuals.module.css';
import { historyMessages as m } from './history-messages';
const minor = (v: string) => BigInt(v.replace('.', ''));
function Plot({
  points,
  currency,
}: {
  points: HistoryPoint[];
  currency: string;
}) {
  const known = points.filter(
    (p): p is HistoryPoint & { net: string } => p.net !== null,
  );
  const values = known.map((p) => minor(p.net)),
    low = values.reduce((a, b) => (a < b ? a : b), 0n),
    high = values.reduce((a, b) => (a > b ? a : b), 0n),
    range = high - low || 1n;
  const start = Date.parse(points[0]!.date),
    end = Date.parse(points.at(-1)!.date);
  const x = (date: string) =>
    end === start
      ? 280
      : 30 + ((Date.parse(date) - start) / (end - start)) * 500;
  const y = (value: bigint) =>
    175 - Number(((value - low) * 14500n) / range) / 100;
  let connected = false;
  const path = points
    .map((p) => {
      if (p.net === null) {
        connected = false;
        return '';
      }
      const prefix = connected ? 'L' : 'M';
      connected = true;
      return `${prefix}${x(p.date)},${y(minor(p.net))}`;
    })
    .join(' ');
  return (
    <section className={css.card} aria-label={m.net(currency)}>
      <h3>{currency}</h3>
      <p>
        {known.at(-1)!.date} · {money(known.at(-1)!.net, currency)}
      </p>
      <figure className={css.figure}>
        <svg viewBox="0 0 560 205" role="img" aria-label={m.net(currency)}>
          {[30, 100, 175].map((v) => (
            <line
              key={v}
              x1="30"
              x2="530"
              y1={v}
              y2={v}
              className={css.gridline}
            />
          ))}
          <line x1="30" x2="530" y1={y(0n)} y2={y(0n)} className={css.zero} />
          <text x="8" y={y(0n) + 4} className={css.label}>
            0
          </text>
          <path d={path} className={css.line} />
          {known.map((p) => (
            <circle
              key={p.date}
              cx={x(p.date)}
              cy={y(minor(p.net))}
              r="5"
              className={css.dot}
            >
              <title>{p.date + ': ' + money(p.net, currency)}</title>
            </circle>
          ))}
        </svg>
        <figcaption className={css.caption}>
          <span>{points[0]!.date}</span>
          <span>{points.at(-1)!.date}</span>
        </figcaption>
      </figure>
      <details className={css.details}>
        <summary>{m.values}</summary>
        <ul>
          {points.map((p) => (
            <li key={p.date}>
              {p.date} · {m.version} {p.revision}:{' '}
              {p.net === null ? m.missing : money(p.net, currency)}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
export function FinancialHistory({ rows }: { rows: HistoryRow[] }) {
  const series = historySeries(rows);
  if (!series.length) return null;
  return (
    <section aria-label={m.title}>
      <h3>{m.title}</h3>
      <p>{m.scope}</p>
      <div className={css.grid}>
        {series.map((s) => (
          <Plot key={s.currency} {...s} />
        ))}
      </div>
    </section>
  );
}
