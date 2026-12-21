import { useId, type Ref } from 'react';
import { cents, decimal, type Projection } from './model';
import { sm } from './messages';
import css from './styles.module.css';
const money = (value: string, currency: string) =>
  value.replace('.', ',') + ' ' + currency;
const percent = (basisPoints: number) =>
  (basisPoints / 100).toLocaleString('sv-SE', { maximumFractionDigits: 2 });
export function ScenarioResults({
  projection,
  headingRef,
}: {
  projection: Projection;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const id = useId(),
    { assumptions: a, points } = projection,
    last = points.at(-1)!;
  const high = points.reduce(
    (top, p) =>
      [p.a, p.b, p.contributed].reduce(
        (value, s) => (cents(s) > value ? cents(s) : value),
        top,
      ),
    0n,
  );
  const path = (key: 'a' | 'b' | 'contributed') =>
    points
      .map(
        (p) =>
          `${p.year === 0 ? 'M' : 'L'}${30 + (p.year / a.years) * 500},${195 - Number((cents(p[key]) * 15000n) / (high || 1n)) / 100}`,
      )
      .join(' ');
  return (
    <section aria-labelledby={id} className={css.results}>
      <div>
        <h2 id={id} ref={headingRef} tabIndex={-1}>
          {sm.result}
        </h2>
        <p>
          {sm.after(a.years)} · {a.currency}
        </p>
        <p>
          {sm.rateSummary(
            percent(a.rateA),
            percent(a.rateB),
            percent(a.inflation),
          )}
        </p>
        <p>
          {sm.labels.start}: {money(a.start, a.currency)} · {sm.labels.monthly}:{' '}
          {money(a.monthly, a.currency)}
        </p>
      </div>
      <div className={css.summaries}>
        {(['a', 'b'] as const).map((key) => (
          <section
            key={key}
            className={css.card}
            aria-label={key === 'a' ? sm.a : sm.b}
          >
            <h3>{key === 'a' ? sm.a : sm.b}</h3>
            <dl>
              <div>
                <dt>{sm.nominal}</dt>
                <dd className={css.amount}>{money(last[key], a.currency)}</dd>
              </div>
              <div>
                <dt>{sm.real}</dt>
                <dd>
                  {money(key === 'a' ? last.realA : last.realB, a.currency)}
                </dd>
              </div>
              <div>
                <dt>{sm.growth}</dt>
                <dd>
                  {money(
                    decimal(cents(last[key]) - cents(last.contributed)),
                    a.currency,
                  )}
                </dd>
              </div>
            </dl>
          </section>
        ))}
        <section className={css.card} aria-label={sm.contributed}>
          <h3>{sm.contributed}</h3>
          <p className={css.amount}>{money(last.contributed, a.currency)}</p>
        </section>
      </div>
      <figure className={css.card}>
        <p className={css.chartScale}>
          {sm.capital} · {money(decimal(high), a.currency)}
        </p>
        <svg
          viewBox="0 0 560 210"
          preserveAspectRatio="none"
          role="img"
          aria-label={sm.chart}
          className={css.plot}
        >
          {[45, 120, 195].map((y) => (
            <line
              key={y}
              x1="30"
              x2="530"
              y1={y}
              y2={y}
              className={css.gridline}
            />
          ))}
          <path d={path('contributed')} className={css.contributions} />
          <path d={path('a')} className={css.lineA} />
          <path d={path('b')} className={css.lineB} />
        </svg>
        <p className={css.chartScale}>0</p>
        <div className={css.axisLabels}>
          <span>{sm.year} 0</span>
          <span>
            {sm.year} {a.years}
          </span>
        </div>
        <figcaption>
          <div className={css.legend}>
            <span>
              <i className={css.swatchA} />
              {sm.a}
            </span>
            <span>
              <i className={css.swatchB} />
              {sm.b}
            </span>
            <span>
              <i className={css.swatchContributions} />
              {sm.contributed}
            </span>
          </div>
          <p>{sm.chartHint}</p>
          {points.every((p) => p.a === p.b) && <p>{sm.equal}</p>}
        </figcaption>
      </figure>
      <details className={css.card}>
        <summary>{sm.table}</summary>
        <div
          className={css.tableScroll}
          role="region"
          aria-label={sm.caption}
          tabIndex={0}
        >
          <table>
            <caption>
              {sm.caption} · {a.currency}
            </caption>
            <thead>
              <tr>
                {[
                  sm.year,
                  sm.contributed,
                  sm.a,
                  sm.b,
                  sm.a + ' · ' + sm.real,
                  sm.b + ' · ' + sm.real,
                ].map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.year}>
                  <th scope="row">{p.year}</th>
                  {[p.contributed, p.a, p.b, p.realA, p.realB].map(
                    (value, index) => (
                      <td key={index}>{money(value, a.currency)}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
