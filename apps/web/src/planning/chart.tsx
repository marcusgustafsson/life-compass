import { AssessmentRadar } from './radar';
import visual from '../visuals/visuals.module.css';
import { useState } from 'react';
import type { Assessment } from '@kompass/contracts/planning';
import { wheelMessages as m } from './messages';
import { styles } from './shared';
export function AssessmentChart({
  current,
  previous,
}: {
  current: Assessment;
  previous?: Assessment | undefined;
}) {
  const [selected, setSelected] = useState<string>();
  const entry =
    current.entries.find((e) => e.areaId === selected) ?? current.entries[0];
  const ids = [
    ...new Set(
      [...current.entries, ...(previous?.entries ?? [])].map((e) => e.areaId),
    ),
  ];
  return (
    <>
      <section aria-label={m.chart} className={styles.card}>
        <h2>{m.chart}</h2>
        <div
          className={
            current.entries.length >= 3 && current.entries.length <= 12
              ? visual.radar
              : undefined
          }
        >
          <AssessmentRadar current={current} previous={previous} />
          <ul className={styles.bars}>
            {current.entries.map((e, index) => (
              <li key={e.areaId}>
                <button
                  className={styles.barButton}
                  type="button"
                  aria-label={m.rating(e.areaTitle, e.satisfaction)}
                  aria-pressed={entry?.areaId === e.areaId}
                  onClick={() => setSelected(e.areaId)}
                >
                  <span>
                    <span className={visual.number} aria-hidden="true">
                      {index + 1}
                    </span>
                    {e.areaTitle}
                  </span>
                  <span>{e.satisfaction}/10</span>
                  <span className={styles.barTrack} aria-hidden="true">
                    <span style={{ width: e.satisfaction * 10 + '%' }} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <table className={styles.table}>
        <caption>{m.table}</caption>
        <thead>
          <tr>
            <th scope="col">{m.area}</th>
            <th scope="col">{m.current}</th>
            <th scope="col">{m.importanceShort}</th>
            <th scope="col">{m.previous}</th>
            <th scope="col">{m.change}</th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => {
            const now = current.entries.find((e) => e.areaId === id),
              before = previous?.entries.find((e) => e.areaId === id);
            const diff =
              now && before
                ? now.satisfaction - before.satisfaction
                : undefined;
            return (
              <tr key={id}>
                <th scope="row">{now?.areaTitle ?? before?.areaTitle}</th>
                <td>{now?.satisfaction ?? m.missing}</td>
                <td>{now?.importance ?? m.missing}</td>
                <td>{before?.satisfaction ?? m.missing}</td>
                <td>
                  {diff === undefined
                    ? m.missing
                    : (diff > 0 ? '+' : '') + diff}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {entry && (
        <section aria-label={m.selected} className={styles.card}>
          <h2>{entry.areaTitle}</h2>
          {(['desired', 'priority', 'reflection', 'improvement'] as const).map(
            (field) =>
              entry[field] && (
                <p key={field} className={styles.text}>
                  <strong>{m[field]}: </strong>
                  {entry[field]}
                </p>
              ),
          )}
        </section>
      )}
    </>
  );
}
