import { useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { Button, Field, Textarea } from '@kompass/design-system';
import {
  assessmentInput,
  assessmentSchema,
  defaultAreaTitles,
  type Assessment,
  type CompassItem,
} from '@kompass/contracts/planning';
import { api } from '../account/api';
import { m, wheelMessages as w } from './messages';
import { SaveForm, styles } from './shared';
import { notes } from './chart';
import css from './wheel.module.css';

interface Scope {
  workspace: string;
  csrf: string;
}
const ok = z.object({ ok: z.boolean() });
export function AreaControls({
  manage,
  workspace,
  csrf,
  items,
  refresh,
}: Scope & {
  manage: RefObject<HTMLAnchorElement | null>;
  items: CompassItem[];
  refresh: () => Promise<void>;
}) {
  const active = items.filter((a) => a.kind === 'area' && !a.archived);
  const [draft, setDraft] = useState<{
    expected: string[];
    rows: CompassItem[];
  }>();
  const [saved, setSaved] = useState(false);
  const rows = draft?.rows ?? active;
  function move(i: number, by: number) {
    const next = rows.slice();
    next.splice(i + by, 0, ...next.splice(i, 1));
    setSaved(false);
    setDraft({
      expected: draft?.expected ?? active.map((a) => a.id),
      rows: next,
    });
  }
  const post = (path: string, body: object) =>
    api('/api/workspaces/' + workspace + '/areas/' + path, ok, {
      method: 'POST',
      csrf,
      body,
    });
  return (
    <div className={css.controls}>
      <Link ref={manage} to={'/workspaces/' + workspace + '/compass'}>
        {w.manage}
      </Link>
      {!items.some((a) => a.kind === 'area') && (
        <section className={styles.card}>
          <p>{defaultAreaTitles.join(' · ')}</p>
          <SaveForm
            label={w.defaults}
            reload={refresh}
            action={async () => {
              await post('defaults', {});
              await refresh();
            }}
          />
        </section>
      )}
      {active.length > 1 && (
        <details className={css.order}>
          <summary>{w.order}</summary>
          <ol>
            {rows.map((row, i) => (
              <li key={row.id}>
                <span>{row.title}</span>
                <Button
                  disabled={!i}
                  aria-label={w.up + ' ' + row.title}
                  onClick={() => move(i, -1)}
                >
                  ↑
                </Button>
                <Button
                  disabled={i === rows.length - 1}
                  aria-label={w.down + ' ' + row.title}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </Button>
              </li>
            ))}
          </ol>
          {draft && (
            <SaveForm
              label={w.saveOrder}
              action={async () => {
                await post('order', {
                  expected: draft.expected,
                  ordered: rows.map((a) => a.id),
                });
                await refresh();
                setDraft(undefined);
                setSaved(true);
              }}
              reload={async () => {
                await refresh();
                setDraft(undefined);
              }}
              secondary={
                <Button onClick={() => setDraft(undefined)}>{m.cancel}</Button>
              }
            />
          )}
          {saved && <p role="status">{w.orderSaved}</p>}
        </details>
      )}
    </div>
  );
}

export function WheelEditor({
  workspace,
  audience,
  csrf,
  active,
  source,
  refresh,
  today,
  onSave,
  cancel,
}: Scope & {
  audience: string;
  active: CompassItem[];
  refresh: () => Promise<void>;
  source: Assessment | null;
  today: string;
  onSave: (id: string) => Promise<void>;
  cancel: () => void;
}) {
  const initial =
    source?.entries
      .filter((e) => active.some((a) => a.id === e.areaId))
      .map((e) => e.areaId) ?? [];
  const [original] = useState(active);
  const inactive = original.filter(
    (a) => !active.some((row) => row.id === a.id),
  );
  const [areas, setAreas] = useState(initial);
  const [opened, setOpened] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  return (
    <section className={styles.card}>
      <h2>{source ? w.revise : w.new}</h2>
      {source && <p>{w.reviseNote}</p>}
      {source && source.entries.length !== initial.length && (
        <p>{w.excluded}</p>
      )}
      <p>{w.dimensionHelp}</p>
      <p>{w.scale}</p>
      <SaveForm
        label={w.save}
        reload={refresh}
        secondary={<Button onClick={cancel}>{m.cancel}</Button>}
        action={async (data) => {
          if (inactive.some((a) => areas.includes(a.id))) return;
          const entries = areas.map((areaId) => {
            const score = (key: string) => {
              const value = data.get(areaId + '-' + key);
              return value ? Number(value) : null;
            };
            return {
              areaId,
              expectedAreaVersion: active.find((a) => a.id === areaId)?.version,
              satisfaction: score('satisfaction'),
              importance: score('importance'),
              target: score('target'),
              ...Object.fromEntries(
                notes.map((key) => [key, data.get(areaId + '-' + key)]),
              ),
            };
          });
          const parsed = assessmentInput.safeParse({
            title: data.get('title'),
            assessedOn: data.get('date'),
            entries,
          });
          setInvalid(!parsed.success);
          if (!parsed.success) return;
          const saved = await api(
            '/api/workspaces/' + workspace + '/assessments',
            assessmentSchema,
            { method: 'POST', csrf, body: parsed.data },
          );
          await onSave(saved.id);
        }}
      >
        <div className={css.fields}>
          <Field
            autoFocus
            label={w.title}
            hint={audience}
            name="title"
            maxLength={80}
            required
            defaultValue={source?.title ?? ''}
          />
          <Field
            label={w.date}
            name="date"
            type="date"
            required
            defaultValue={source?.assessedOn ?? today}
          />
        </div>
        <fieldset className={styles.fieldset}>
          <legend>{w.choose}</legend>
          <div className={css.choices}>
            {active.map((a) => (
              <label key={a.id} className={styles.check}>
                <input
                  type="checkbox"
                  checked={areas.includes(a.id)}
                  disabled={!areas.includes(a.id) && areas.length >= 30}
                  onChange={(e) => {
                    if (e.target.checked && !opened.includes(a.id))
                      setOpened([...opened, a.id]);
                    setAreas(
                      e.target.checked
                        ? [...areas, a.id]
                        : areas.filter((id) => id !== a.id),
                    );
                  }}
                />
                {a.title}
              </label>
            ))}
          </div>
        </fieldset>
        {inactive
          .filter((a) => areas.includes(a.id))
          .map((a) => (
            <p key={a.id} role="alert">
              {a.title} · {w.inactive}{' '}
              <Button
                onClick={() => setAreas(areas.filter((id) => id !== a.id))}
              >
                {w.remove}
              </Button>
            </p>
          ))}
        {[...active, ...inactive]
          .filter((a) => opened.includes(a.id))
          .map((a) => {
            const prior = source?.entries.find((e) => e.areaId === a.id);
            return (
              <div key={a.id} hidden={!areas.includes(a.id)}>
                <fieldset
                  disabled={!areas.includes(a.id)}
                  className={styles.fieldset}
                >
                  <legend>{a.title}</legend>
                  {a.description && (
                    <p className={styles.text}>{a.description}</p>
                  )}
                  <div className={css.scores}>
                    {(['satisfaction', 'importance', 'target'] as const).map(
                      (key) => (
                        <Field
                          key={key}
                          label={w[key]}
                          name={a.id + '-' + key}
                          type="number"
                          step={1}
                          min={1}
                          max={10}
                          defaultValue={prior?.[key] ?? ''}
                        />
                      ),
                    )}
                  </div>
                  <div className={css.fields}>
                    {notes.map((key) => (
                      <Textarea
                        key={key}
                        label={w[key]}
                        name={a.id + '-' + key}
                        defaultValue={prior?.[key] ?? ''}
                        maxLength={2000}
                      />
                    ))}
                  </div>
                </fieldset>
              </div>
            );
          })}
        {invalid && <p role="alert">{w.requiredArea}</p>}
      </SaveForm>
    </section>
  );
}
