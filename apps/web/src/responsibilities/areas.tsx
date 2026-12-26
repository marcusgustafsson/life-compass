import { useHousehold } from './household';
import { useState } from 'react';
import { Field, Button, Select } from '@kompass/design-system';
import { Icon } from '../ui/icon';
import { categories } from './examples';
import { m, labels } from './copy';
import { assign, roles, divided, type Choice, type Area } from './model';
import { count, duration, Modal, RoleSummary } from './shared';
import css from './style.module.css';
export function Options() {
  const { options, label } = useHousehold();
  return options.map((w) => (
    <option value={w} key={w}>
      {label(w)}
    </option>
  ));
}
export function Editor({
  areas,
  current,
  close,
  save,
}: {
  areas: Area[];
  current: Area | null;
  close: () => void;
  save: (a: Area) => void;
}) {
  const [a, set] = useState<Area>(
    () =>
      current ?? {
        id: 'custom-' + areas.length,
        name: '',
        category: 0,
        roles: assign('later'),
        minutes: null,
      },
  );
  const [split, toggle] = useState(divided(a.roles));
  const [error, fail] = useState('');
  return (
    <Modal title={current ? m.edit + ' ' + a.name : m.add} close={close}>
      <form
        className={css.stack}
        onSubmit={(e) => {
          e.preventDefault();
          const name = a.name.trim();
          if (
            !name ||
            (a.minutes !== null &&
              (!Number.isInteger(a.minutes) ||
                a.minutes < 0 ||
                a.minutes > 10080))
          )
            return fail(m.invalid);
          if (
            areas.some(
              (row) =>
                row.id !== a.id &&
                row.name.toLocaleLowerCase('sv') ===
                  name.toLocaleLowerCase('sv'),
            )
          )
            return fail(m.duplicate);
          save({
            ...a,
            name,
            minutes: a.roles.do === 'skip' ? null : a.minutes,
          });
        }}
      >
        <Field
          label={m.name}
          maxLength={70}
          required
          value={a.name}
          onChange={(e) => set({ ...a, name: e.target.value })}
        />
        <Select
          label={m.category}
          value={a.category}
          onChange={(e) => set({ ...a, category: Number(e.target.value) })}
        >
          {categories.map((c, i) => (
            <option key={c} value={i}>
              {c}
            </option>
          ))}
        </Select>
        <p>{split ? m.hint : m.same}</p>
        <label className={css.check}>
          <input
            type="checkbox"
            checked={split}
            onChange={(e) => {
              toggle(e.target.checked);
              if (!e.target.checked)
                set({ ...a, roles: assign(a.roles.owner) });
            }}
          />
          {m.divide}
        </label>
        {(split ? roles : (['owner'] as const)).map((key) => (
          <Select
            key={key}
            label={split ? labels[key] : m.allRoles}
            value={a.roles[key]}
            onChange={(e) => {
              const who = e.target.value as Choice;
              set({
                ...a,
                roles: split ? { ...a.roles, [key]: who } : assign(who),
              });
            }}
          >
            <Options />
          </Select>
        ))}
        {a.roles.do !== 'skip' ? (
          <Field
            type="number"
            label={m.minutes}
            min={0}
            max={10080}
            hint={m.optional}
            value={a.minutes ?? ''}
            onChange={(e) =>
              set({
                ...a,
                minutes: e.target.value === '' ? null : Number(e.target.value),
              })
            }
          />
        ) : (
          <p>{m.noPlan}</p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className={css.actions}>
          <Button type="submit">{m.save}</Button>
          <Button onClick={close}>{m.cancel}</Button>
        </div>
      </form>
    </Modal>
  );
}
export function AreaRows({
  rows,
  edit,
}: {
  rows: Area[];
  edit?: (a: Area) => void;
}) {
  return (
    <ul className={css.rows}>
      {rows.map((a) => (
        <li key={a.id}>
          <div>
            <strong>{a.name}</strong>
            <small>
              {categories[a.category]}
              {a.minutes !== null && a.roles.do !== 'skip'
                ? ' · ' + duration(a.minutes)
                : ''}
            </small>
          </div>
          <RoleSummary area={a} />
          {edit && (
            <button
              className={css.icon}
              aria-label={m.edit + ' ' + a.name}
              onClick={() => edit(a)}
            >
              <Icon name="arrow" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
export function Areas({
  areas,
  edit,
  review,
}: {
  areas: Area[];
  edit: (a: Area | null) => void;
  review: (a: Area[]) => void;
}) {
  const [category, cat] = useState(''),
    [query, search] = useState(''),
    [filter, show] = useState('any');
  const filters = {
    any: () => true,
    unowned: (a: Area) => a.roles.owner === 'later',
    split: (a: Area) => divided(a.roles),
    shared: (a: Area) => Object.values(a.roles).includes('both'),
    rotating: (a: Area) => Object.values(a.roles).includes('rotate'),
  };
  const rows = areas.filter(
    (a) =>
      (!category || a.category === Number(category)) &&
      a.name
        .toLocaleLowerCase('sv')
        .includes(query.trim().toLocaleLowerCase('sv')) &&
      filters[filter as keyof typeof filters](a),
  );
  return (
    <div className={css.stack}>
      <div className={css.bar}>
        <details>
          <summary>{m.explain}</summary>
          <p>{m.hint}</p>
        </details>
        <div className={css.actions}>
          <Button onClick={() => edit(null)}>+ {m.add}</Button>
          <Button className={css.primary} onClick={() => review(rows)}>
            {m.guide}
          </Button>
        </div>
      </div>
      <section className={css.card}>
        <div className={css.tools}>
          <Field
            type="search"
            label={m.query}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <Select
            label={m.category}
            value={category}
            onChange={(e) => cat(e.target.value)}
          >
            <option value="">{m.all}</option>
            {categories.map((c, i) => (
              <option key={c} value={i}>
                {c}
              </option>
            ))}
          </Select>
          <Select
            label={m.filter}
            value={filter}
            onChange={(e) => show(e.target.value)}
          >
            {Object.keys(filters).map((key) => (
              <option value={key} key={key}>
                {m[key as keyof typeof filters]}
              </option>
            ))}
          </Select>
        </div>
        <div className={css.bar}>
          <small role="status">
            {rows.length} {m.of} {count(areas.length)}
          </small>
          {(query || category || filter !== 'any') && (
            <button
              className={css.link}
              onClick={() => {
                cat('');
                search('');
                show('any');
              }}
            >
              {m.clear}
            </button>
          )}
        </div>
        {rows.length ? <AreaRows rows={rows} edit={edit} /> : <p>{m.none}</p>}
      </section>
    </div>
  );
}
