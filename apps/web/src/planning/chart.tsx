import { AssessmentRadar, type Dimension } from './radar';
import visual from '../visuals/visuals.module.css';
import { useState } from 'react';
import { Select } from '@kompass/design-system';
import type { Assessment } from '@kompass/contracts/planning';
import { wheelMessages as m } from './messages';
import { styles } from './shared';
import css from './wheel.module.css';

type Mode = keyof typeof m.modes;
export const notes = [
  'working',
  'improvement',
  'nextAction',
  'reflection',
  'desired',
  'priority',
] as const;
const dimensions = ['satisfaction', 'importance', 'target'] as const;

export function AssessmentChart({
  current,
  previous,
}: {
  current: Assessment;
  previous?: Assessment | undefined;
}) {
  const [selected, setSelected] = useState<string>();
  const [mode, setMode] = useState<Mode>('satisfaction');
  const overlay =
    mode === 'currentTarget'
      ? 'target'
      : mode === 'currentImportance'
        ? 'importance'
        : undefined;
  const dimension: Dimension =
    mode === 'currentTarget' || mode === 'currentImportance'
      ? 'satisfaction'
      : mode;
  const entry =
    current.entries.find((e) => e.areaId === selected) ?? current.entries[0];
  const before = new Map(previous?.entries.map((e) => [e.areaId, e]));
  const ids = [
    ...new Set([...current.entries.map((e) => e.areaId), ...before.keys()]),
  ];
  const prompts = current.entries.flatMap((e) => {
    const prior = before.get(e.areaId)?.satisfaction;
    if (e.satisfaction === null) return [];
    const question =
      e.importance !== null && e.importance >= 8 && e.satisfaction <= 5
        ? m.attention
        : e.target !== null && e.target - e.satisfaction >= 3
          ? m.gap
          : previous &&
              previous.assessedOn <= current.assessedOn &&
              prior != null &&
              e.satisfaction > prior
            ? m.progress
            : null;
    return question ? [{ id: e.areaId, title: e.areaTitle, question }] : [];
  });
  return (
    <>
      <section aria-label={m.chart} className={styles.card + ' ' + css.chart}>
        <div className={css.top}>
          <h2>{m.chart}</h2>
          <Select
            label={m.chartMode}
            value={mode}
            onChange={(e) => setMode(e.target.value as Mode)}
          >
            {Object.entries(m.modes).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        {previous && overlay && <p>{m.historyHint}</p>}
        <div
          className={
            current.entries.length >= 3 && current.entries.length <= 12
              ? visual.radar
              : undefined
          }
        >
          <AssessmentRadar
            current={current}
            previous={previous}
            dimension={dimension}
            overlay={overlay}
          />
          <ul className={css.list}>
            {current.entries.map((e, i) => {
              const value = e[dimension];
              const other = overlay
                ? e[overlay]
                : before.get(e.areaId)?.[dimension];
              const pair = !!overlay || !!previous;
              return (
                <li key={e.areaId}>
                  <button
                    type="button"
                    className={css.area}
                    aria-pressed={entry?.areaId === e.areaId}
                    aria-label={
                      m.rating(e.areaTitle, value) +
                      (overlay
                        ? ' · ' + m.modes[overlay] + ' ' + (other ?? m.blank)
                        : '')
                    }
                    onClick={() => setSelected(e.areaId)}
                  >
                    <span>
                      <span className={visual.number} aria-hidden="true">
                        {i + 1}
                      </span>
                      {e.areaTitle}
                    </span>
                    <span>
                      {value ?? m.missing}
                      {pair ? ' · ' + (other ?? m.missing) : '/10'}
                    </span>
                    <span className={css.track} aria-hidden="true">
                      {value !== null && (
                        <span style={{ width: value * 10 + '%' }} />
                      )}
                      {other != null && (
                        <i style={{ left: other * 10 + '%' }} />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        {entry && (
          <section
            aria-label={m.selected}
            className={css.focus}
            aria-live="polite"
          >
            <h3>{entry.areaTitle}</h3>
            {entry.areaDescription && (
              <p className={styles.text}>{entry.areaDescription}</p>
            )}
            {notes.map(
              (field) =>
                entry[field] && (
                  <p key={field} className={styles.text}>
                    <strong>{m[field]} </strong>
                    {entry[field]}
                  </p>
                ),
            )}
          </section>
        )}
      </section>
      {prompts.length > 0 && (
        <section aria-label={m.prompts} className={styles.card}>
          <h2>{m.prompts}</h2>
          {prompts.slice(0, 3).map((p) => (
            <p key={p.id} className={styles.text}>
              <strong>{p.title}</strong> · {p.question}
            </p>
          ))}
        </section>
      )}
      <div className={css.values}>
        <table className={styles.table}>
          <caption>
            {m.table} · {m.noScore}
          </caption>
          <thead>
            <tr>
              <th scope="col">{m.area}</th>
              {dimensions.map((key) => (
                <th key={key} scope="col">
                  {m.modes[key]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => {
              const now = current.entries.find((e) => e.areaId === id),
                old = before.get(id);
              return (
                <tr key={id}>
                  <th scope="row">
                    {now?.areaTitle ?? old?.areaTitle}
                    {now && old && now.areaTitle !== old.areaTitle && (
                      <small>
                        {m.earlier} · {old.areaTitle}
                      </small>
                    )}
                  </th>
                  {dimensions.map((key) => {
                    const value = now?.[key],
                      prior = old?.[key];
                    const delta =
                      value != null && prior != null ? value - prior : null;
                    return (
                      <td key={key}>
                        {value ?? m.missing}
                        {previous && (
                          <small>
                            {m.previous} {prior ?? m.missing}
                            {delta !== null &&
                              ' (' + (delta > 0 ? '+' : '') + delta + ')'}
                          </small>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
