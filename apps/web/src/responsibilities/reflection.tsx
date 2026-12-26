import { useHousehold } from './household';
import { useState } from 'react';
import { Button, Select, Textarea } from '@kompass/design-system';
import { m, short, prompts, levels } from './copy';
import {
  questions,
  visible,
  needsReview,
  type Values,
  type Answer,
  type Journal,
  type Person,
  type Question,
  type Area,
} from './model';
import { Avatar, Modal } from './shared';
import css from './style.module.css';
const scale = (q: Question) =>
  q === 'help'
    ? levels.help
    : q === 'total' || q === 'mental'
      ? levels.load
      : levels.enough;
export function Responses({
  values,
  areas,
}: {
  values: Values;
  areas: Pick<Area, 'id' | 'name'>[];
}) {
  return (
    <div className={css.stack}>
      {questions.map(
        (q) =>
          values[q] && (
            <div key={q}>
              <strong>
                {short[q]} · {values[q]} {m.of} 5
              </strong>
              <small>{scale(q)[values[q]! - 1]}</small>
            </div>
          ),
      )}
      {values.area && (
        <p>
          {m.area} · {areas.find((a) => a.id === values.area)?.name}
        </p>
      )}
      {values.note && <p>{values.note}</p>}
      {!Object.keys(values).length && <p>{m.hidden}</p>}
    </div>
  );
}
export function Feelings({
  person,
  journal,
  joint = false,
  areas,
}: {
  areas: Area[];
  person: Person;
  journal: Journal;
  joint?: boolean;
}) {
  const { ids, label, tone, weeks } = useHousehold();
  const viewers = joint ? ids : [person];
  const [metric, change] = useState<Question>('total');
  const [selected, open] = useState<{ p: string; i: number }>();
  const row = selected && journal[selected.p]?.[selected.i];
  const detail = selected &&
    row && {
      title: label(selected.p) + ' · ' + weeks[selected.i],
      values: joint ? visible(row) : row.values,
    };
  return (
    <section className={css.card}>
      <div className={css.bar}>
        <h3>{joint ? m.overall : m.mine}</h3>
        <Select
          label={m.feel}
          value={metric}
          onChange={(e) => change(e.target.value as Question)}
        >
          {questions.map((q) => (
            <option key={q} value={q}>
              {short[q]}
            </option>
          ))}
        </Select>
      </div>
      <p>
        {joint ? m.sharedOnly : m.private} {m.noInference}
      </p>
      {viewers.map((p) => (
        <div key={p}>
          <strong className={css.person}>
            <Avatar who={p} />
            {label(p)}
          </strong>
          <div className={css.history}>
            {journal[p]!.slice(-4).map((answer, offset) => {
              const i = weeks.length - 4 + offset;
              const values = joint ? visible(answer) : answer.values;
              const score = values[metric];

              return (
                <button
                  key={i}
                  disabled={!score}
                  onClick={() => open({ p, i })}
                >
                  <span className={css.sr}>
                    {label(p)} · {short[metric]} ·{' '}
                  </span>
                  <span>{weeks[i]} </span>
                  <span className={css.track}>
                    <span
                      data-who={tone(p)}
                      style={{ width: (score ?? 0) * 20 + '%' }}
                    />
                  </span>
                  <strong>
                    {score ? (
                      score + '/5'
                    ) : (
                      <>
                        –<span className={css.sr}> {m.noAnswer}</span>
                      </>
                    )}
                  </strong>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <small>
        1 · {scale(metric)[0]} &nbsp; 5 · {scale(metric)[4]}
      </small>
      {detail && (
        <Modal title={detail.title} close={() => open(undefined)}>
          <Responses areas={areas} values={detail.values} />
        </Modal>
      )}
    </section>
  );
}
export function Reflection({
  person,
  journal,
  save,
  plan,
  areas,
}: {
  areas: Area[];
  person: Person;
  journal: Journal;
  save: (index: number, a: Answer) => void;
  plan: () => void;
}) {
  const { weeks, ids, label, live } = useHousehold();
  const partners = ids.filter((id) => id !== person);
  const [index, week] = useState(weeks.length - 1);
  const original = journal[person]![index]!;
  const [draft, set] = useState(original);
  const recipient =
    draft.recipient ?? (partners.length === 1 ? partners[0] : undefined);
  const submit = (entry: Answer, message: string) => {
    save(index, {
      ...entry,
      recipient: entry.shared.length ? (recipient ?? null) : null,
    });
    if (!live) notify(message);
  };
  const [notice, notify] = useState('');
  const update = (k: keyof Values, v: number | string | undefined) => {
    const values = { ...draft.values, [k]: v };
    if (v === undefined || v === '') delete values[k];
    set({ ...draft, values, shared: draft.shared.filter((x) => x !== k) });
    notify('');
  };
  const share = (k: keyof Values) =>
    recipient && (
      <label className={css.check}>
        <input
          type="checkbox"
          checked={draft.shared.includes(k)}
          disabled={!draft.values[k]}
          onChange={(e) => {
            set({
              ...draft,
              shared: e.target.checked
                ? [...draft.shared, k]
                : draft.shared.filter((x) => x !== k),
            });
            notify('');
          }}
        />
        {m.share} {short[k].toLocaleLowerCase('sv')} {m.with} {label(recipient)}
      </label>
    );
  return (
    <div className={css.stack}>
      <section className={css.card}>
        <div className={css.bar}>
          <h2>{m.reflection}</h2>
          <Select
            label={m.period}
            value={index}
            onChange={(e) => {
              const i = Number(e.target.value);
              week(i);
              set(journal[person]![i]!);
              notify('');
            }}
          >
            {weeks.map((w, i) => (
              <option value={i} key={w}>
                {w}
                {i === weeks.length - 1 ? ' · ' + m.active : ''}
              </option>
            ))}
          </Select>
        </div>
        <p>
          {m.private} {m.privacy} {live && m.journalBoundary}
        </p>
        {!partners.length && <p>{m.noSharing}</p>}
        {partners.length > 1 && (
          <Select
            label={m.recipient}
            value={recipient ?? ''}
            onChange={(e) =>
              set({ ...draft, recipient: e.target.value || null, shared: [] })
            }
          >
            <option value="">{m.chooseRecipient}</option>
            {partners.map((id) => (
              <option key={id} value={id}>
                {label(id)}
              </option>
            ))}
          </Select>
        )}
        <div className={css.questions}>
          {questions.map((q) => (
            <fieldset className={css.inset} key={q}>
              <legend>{prompts[q]}</legend>
              <div className={css.scale}>
                {scale(q).map((text, i) => (
                  <label key={text}>
                    <input
                      type="radio"
                      name={q}
                      aria-label={i + 1 + ' · ' + text}
                      checked={draft.values[q] === i + 1}
                      onChange={() => update(q, i + 1)}
                    />
                    <span>{i + 1}</span>
                  </label>
                ))}
              </div>
              <div className={css.bar}>
                <small>{scale(q)[0]}</small>
                <small>{scale(q)[4]}</small>
              </div>
              <div className={css.bar}>
                {share(q)}
                {draft.values[q] && (
                  <button
                    className={css.link}
                    onClick={() => update(q, undefined)}
                  >
                    {m.undo}
                  </button>
                )}
              </div>
            </fieldset>
          ))}
          <div className={css.inset}>
            <Textarea
              label={m.note}
              maxLength={500}
              value={draft.values.note ?? ''}
              onChange={(e) => update('note', e.target.value)}
            />
            {share('note')}
            <Select
              label={m.related}
              value={draft.values.area ?? ''}
              onChange={(e) => update('area', e.target.value)}
            >
              <option value="">{m.noArea}</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            {share('area')}
          </div>
        </div>
        <div className={css.actions}>
          <Button
            className={css.primary}
            onClick={() => {
              if (!Object.keys(draft.values).length) return notify(m.choose);
              submit(draft, m.journalDone);
            }}
          >
            {m.journalSave}
          </Button>
          {original.shared.length > 0 && (
            <Button
              onClick={() => {
                submit({ ...original, shared: [] }, m.withdrawn);
                set({ ...draft, shared: [] });
              }}
            >
              {m.withdraw}
            </Button>
          )}
          {Object.keys(original.values).length > 0 && (
            <button
              className={css.link}
              onClick={() => {
                const empty = { values: {}, shared: [] };
                submit(empty, m.deleted);
                set(empty);
              }}
            >
              {m.removeAnswer}
            </button>
          )}
        </div>
        {notice && <p role="status">{notice}</p>}
        {index === weeks.length - 1 && needsReview(original.values) && (
          <div className={css.inset}>
            <p>{m.high}</p>
            <Button onClick={plan}>{m.openPlan}</Button>
          </div>
        )}
      </section>
      <Feelings areas={areas} journal={journal} person={person} />
    </div>
  );
}
