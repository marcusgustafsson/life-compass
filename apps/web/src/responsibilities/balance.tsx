import { useHousehold } from './household';
import { useState } from 'react';
import { Select } from '@kompass/design-system';
import {
  distribution,
  roles,
  type Area,
  type Person,
  type Metric,
  type Journal,
} from './model';
import { labels, m } from './copy';
import { count, duration, Avatar, Modal } from './shared';
import { AreaRows } from './areas';
import { Feelings } from './reflection';
import css from './style.module.css';
type Detail = { title: string; rows: Area[]; historical: boolean };
type Open = (detail: Detail) => void;
function Bar({
  metric,
  areas,
  open,
  week,
}: {
  metric: Metric;
  areas: Area[];
  open: Open;
  week?: string;
}) {
  const { label, tone, history } = useHousehold();
  const { groups, total, missing } = distribution(areas, metric);
  const format = metric === 'time' ? duration : count;
  const title = week ?? labels[metric];
  const show = (label: string, rows: Area[]) =>
    open({
      title: title + ' · ' + label,
      rows,
      historical: !!week && week !== history.at(-1),
    });
  return (
    <div className={css.stack}>
      <div className={css.bar}>
        <h3>{title}</h3>
        <span>{format(total)}</span>
      </div>
      {total > 0 ? (
        <div className={css.segments}>
          {groups.map(
            (g) =>
              g.value > 0 && (
                <button
                  tabIndex={-1}
                  aria-hidden="true"
                  key={g.who}
                  data-who={tone(g.who)}
                  title={label(g.who) + ' · ' + format(g.value)}
                  style={{ flex: g.value }}
                  onClick={() => show(label(g.who), g.rows)}
                />
              ),
          )}
        </div>
      ) : (
        <small>{m.empty}</small>
      )}
      <div className={css.legend}>
        {groups.map((g) => (
          <button
            key={g.who}

            onClick={() => show(label(g.who), g.rows)}
          >
            <span className={css.sr}>{title} · </span>
            <Avatar who={g.who} />
            <span>{label(g.who)} </span>
            <strong>
              {metric === 'time' ? (
                duration(g.value)
              ) : (
                <>
                  {g.value}
                  <span className={css.sr}>
                    {' '}
                    {g.value === 1 ? m.area : m.areas}
                  </span>
                </>
              )}
            </strong>
          </button>
        ))}
      </div>
      {!!missing.length && (
        <button className={css.link} onClick={() => show(m.missing, missing)}>
          {m.missing} · {count(missing.length)}
        </button>
      )}
    </div>
  );
}
export function Balance({
  areas,
  past,
  person,
  journal,
  edit,
}: {
  areas: Area[];
  past: Area[][];
  person: Person;
  journal: Journal;
  edit: (a: Area) => void;
}) {
  const { history, live } = useHousehold();
  const [detail, open] = useState<Detail>();
  const [metric, choose] = useState<Metric>('owner');
  const metrics: Metric[] = [...roles, 'time'];
  const both = areas.filter((a) => Object.values(a.roles).includes('both'));
  const later = areas.filter((a) => a.roles.owner === 'later');
  return (
    <div className={css.stack}>
      <div className={css.bar}>
        <div>
          <h2>{m.balance}</h2>
          <p>{m.balanceHelp}</p>
        </div>
        <details>
          <summary>{m.method}</summary>
          <p>{m.math}</p>
        </details>
      </div>
      <div className={css.grid}>
        {metrics.map((k) => (
          <section className={css.card} key={k}>
            <Bar metric={k} areas={areas} open={open} />
            {k === 'time' && <small>{m.timeHint}</small>}
          </section>
        ))}
      </div>
      <div className={css.grid}>
        {[
          { title: m.shared, rows: both, who: 'both' as const },
          { title: m.unowned, rows: later, who: 'later' as const },
        ].map(({ title, rows, who }) => (
          <button
            key={title}
            className={css.tile}
            onClick={() => open({ title, rows, historical: false })}
          >
            <Avatar who={who} />
            <strong>
              {title} · {count(rows.length)}
            </strong>
            <span>→</span>
          </button>
        ))}
      </div>
      <Feelings areas={areas} joint person={person} journal={journal} />
      <section className={css.card}>
        <div className={css.bar}>
          <h2>{m.trend}</h2>
          <Select
            label={m.metric}
            value={metric}
            onChange={(e) => choose(e.target.value as Metric)}
          >
            {metrics.map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
          </Select>
        </div>
        <p>{live ? m.savedHistory : m.trendHint}</p>
        {[...past, areas].map((rows, i) => (
          <div className={css.period} key={i}>
            <Bar areas={rows} week={history[i]!} open={open} metric={metric} />
          </div>
        ))}
      </section>
      {detail && (
        <Modal title={detail.title} close={() => open(undefined)}>
          {detail.historical && <small>{m.history}</small>}
          {detail.rows.length ? (
            <AreaRows
              rows={detail.rows}
              {...(!detail.historical
                ? {
                    edit: (a: Area) => {
                      open(undefined);
                      edit(a);
                    },
                  }
                : {})}
            />
          ) : (
            <p>{m.empty}</p>
          )}
        </Modal>
      )}
    </div>
  );
}
