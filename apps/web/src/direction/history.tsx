import { useState, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button, Field, Select } from '@kompass/design-system';
import { yearParams } from '@kompass/contracts/annual';
import {
  timeline,
  reflectionKind,
  type Reflection,
} from '@kompass/contracts/direction';
import type { Session } from '@kompass/contracts/accounts';
import { PageHeading } from '../page-help';
import { WorkspaceFrame, styles } from '../planning/shared';
import { a } from '../planning/annual-messages';
import { ScopedData } from './scope';
import { d } from './messages';
import css from './direction.module.css';

export function ReflectionHistory({ session }: { session: Session }) {
  const { year } = useParams();
  return (
    <WorkspaceFrame session={session}>
      {(id) =>
        yearParams.safeParse({ id, year }).success && year ? (
          <ScopedData
            key={year}
            scope={{ workspace: id, actor: session.user!.id }}
            path={'history/' + year}
            schema={timeline}
          >
            {(items) => <History year={year} id={id} items={items} />}
          </ScopedData>
        ) : (
          <p role="alert">{a.invalidYear}</p>
        )
      }
    </WorkspaceFrame>
  );
}
function label(item: Reflection) {
  return (
    d.kinds[item.kind] +
    ' · ' +
    item.start +
    ' – ' +
    item.end +
    (item.revision ? ' · ' + d.revision + ' ' + item.revision : '')
  );
}
export function RecordedReflection({ item }: { item: Reflection }) {
  return (
    <div className={css.record}>
      <h3>{label(item)}</h3>
      <p className={styles.meta}>
        {d.saved} {new Date(item.recordedAt).toLocaleString('sv-SE')}
      </p>
      <dl>
        {(Object.keys(d.fields) as (keyof typeof d.fields)[]).map(
          (field) =>
            item[field] && (
              <div key={field}>
                <dt>{d.fields[field]}</dt>
                <dd>{item[field]}</dd>
              </div>
            ),
        )}
      </dl>
    </div>
  );
}
function History({
  items,
  year,
  id,
}: {
  items: Reflection[];
  year: string;
  id: string;
}) {
  const root = '/workspaces/' + id,
    navigate = useNavigate(),
    ref = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState(''),
    [selection, setSelection] = useState<Reflection[]>([]);
  const visible = items.filter((v) => !filter || v.kind === filter);
  return (
    <>
      <PageHeading firstStep={ref}>{d.history}</PageHeading>
      <p className={styles.lead}>{d.historyIntro}</p>
      <div className={styles.actions}>
        <form
          className={styles.actions}
          onSubmit={(e) => {
            e.preventDefault();
            void navigate(root + '/history/' + ref.current!.value);
          }}
        >
          <Field
            ref={ref}
            type="number"
            label={a.year}
            min={1900}
            max={2200}
            required
            defaultValue={year}
          />
          <Button type="submit">{a.showYear}</Button>
        </form>
        <Select
          label={d.filter}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setSelection([]);
          }}
        >
          <option value="">{d.all}</option>
          {reflectionKind.options.map((k) => (
            <option key={k} value={k}>
              {d.kinds[k]}
            </option>
          ))}
        </Select>
      </div>
      {selection.length === 2 && (
        <section aria-label={d.comparison}>
          <h2>{d.comparison}</h2>
          <div className={css.grid}>
            {selection.map((item, i) => (
              <div className={styles.card} key={i}>
                <RecordedReflection item={item} />
              </div>
            ))}
          </div>
        </section>
      )}
      {!!selection.length && (
        <Button onClick={() => setSelection([])}>{d.clear}</Button>
      )}
      {!visible.length && <p role="status">{d.nothing}</p>}
      {visible.map((item, i) => {
        const week = item.kind === 'weekly' || item.kind === 'agreement',
          checked = selection.includes(item);
        return (
          <article
            className={styles.card}
            key={item.kind + item.recordedAt + i}
          >
            <details className={css.record}>
              <summary>
                {label(item)}
                {item.theme && ' · ' + item.theme}
              </summary>
              <RecordedReflection item={item} />
              <Link
                to={root + (week ? '/week/' + item.start : '/year/' + year)}
              >
                {week ? d.week : d.year}
              </Link>
            </details>
            <label className={styles.check}>
              <input
                type="checkbox"
                aria-label={d.compare + ' ' + label(item)}
                checked={checked}
                disabled={selection.length === 2 && !checked}
                onChange={() =>
                  setSelection(
                    checked
                      ? selection.filter((x) => x !== item)
                      : [...selection, item],
                  )
                }
              />
              {d.compare}
            </label>
          </article>
        );
      })}
      <Link to={root + '/year/' + year}>{d.year}</Link>
    </>
  );
}
