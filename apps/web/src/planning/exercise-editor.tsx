import { useState, useRef } from 'react';
import { Button, Field, Textarea } from '@kompass/design-system';
import {
  exerciseEntry,
  type ExerciseEntry,
  type ExerciseInput,
  type ExerciseKind,
  type ExerciseSession,
} from '@kompass/contracts/exercises';
import { ApiError } from '../account/api';
import { styles } from './shared';
import { m } from './messages';
import { x } from './exercise-messages';
import css from './exercise.module.css';

export function questions(personal: boolean) {
  return personal ? x.questions : x.groupQuestions;
}
export function fields(kind: ExerciseKind, personal: boolean) {
  return Object.entries(
    kind === 'value'
      ? x.valueFields
      : personal
        ? x.roleFields
        : x.groupRoleFields,
  ) as [keyof Omit<ExerciseEntry, 'important' | 'title'>, string][];
}
function newEntry(title: string) {
  return exerciseEntry.parse({ title });
}
function begin(
  kind: ExerciseKind,
  draft: ExerciseSession | undefined,
): ExerciseInput {
  if (draft)
    return {
      kind,
      id: draft.id,
      expectedVersion: draft.version,
      step: draft.step,
      questions: draft.questions,
      entries: draft.entries,
      reflection: draft.reflection,
      nextAction: draft.nextAction,
      complete: false,
    };
  return {
    kind,
    expectedVersion: 0,
    step: 1,
    questions: kind === 'mission' ? questions(true).map(() => '') : [],
    entries: kind === 'mission' ? [newEntry('')] : [],
    reflection: '',
    nextAction: '',
    complete: false,
  };
}
export function ExerciseEditor({
  kind,
  draft,
  personal,
  save,
  close,
  reload,
}: {
  kind: ExerciseKind;
  draft: ExerciseSession | undefined;
  personal: boolean;
  save: (input: ExerciseInput) => Promise<void>;
  close: () => void;
  reload: () => Promise<void>;
}) {
  const [data, setData] = useState(() => begin(kind, draft));
  const { entries, step } = data;
  const [custom, setCustom] = useState('');
  const [warning, setWarning] = useState('');
  const [pending, setPending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const update = (i: number, patch: Partial<ExerciseEntry>) =>
    setData({
      ...data,
      entries: entries.map((e, j) => (i === j ? { ...e, ...patch } : e)),
    });
  const remove = (i: number) => {
    setWarning('');
    setData({ ...data, entries: entries.filter((_, j) => i !== j) });
  };
  const position = (name: string) =>
    entries.findIndex(
      (e) =>
        e.title.toLocaleLowerCase('sv-SE') === name.toLocaleLowerCase('sv-SE'),
    );
  function add(name: string) {
    const title = name.trim();
    if (!title || position(title) >= 0 || entries.length >= 12) {
      setWarning(x.invalid);
      return;
    }
    setWarning('');
    const next = { ...data, entries: [...entries, newEntry(title)] };
    setData(next);
    return next;
  }
  function pendingEntry() {
    if (!custom.trim()) return data;
    const next = add(custom);
    if (next) setCustom('');
    return next;
  }
  function move(delta: number) {
    const next = pendingEntry();
    if (!next) return;
    if (delta > 0 && !next.entries.length) {
      setWarning(x.need);
      return;
    }
    if (step === 2 && delta > 0 && !next.entries[0]?.title.trim()) {
      setWarning(x.needTitle);
      return;
    }
    setWarning('');
    setData({ ...next, step: step + delta });
    heading.current?.focus();
  }
  async function submit(complete: boolean) {
    const next = pendingEntry();
    if (!next) return;
    setPending(true);
    setWarning('');
    try {
      await save({ ...next, complete });
    } catch (error) {
      setWarning(
        error instanceof ApiError && error.status === 409
          ? x.conflict
          : m.failed,
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section className={css.panel}>
      <div className={css.meter}>
        <span>{x.step(step)}</span>
        <progress max={3} value={step} aria-label={x.step(step)} />
      </div>
      <h2 tabIndex={-1} ref={heading}>
        {x.steps[step - 1]} · {x.names[kind]}
      </h2>
      <fieldset disabled={pending} className={css.controls}>
        {step === 1 &&
          (kind === 'mission' ? (
            questions(personal).map((question, i) => (
              <Textarea
                key={question}
                rows={2}
                label={question}
                maxLength={1500}
                value={data.questions[i] ?? ''}
                onChange={(event) =>
                  setData({
                    ...data,
                    questions: questions(personal).map((_, j) =>
                      i === j ? event.target.value : (data.questions[j] ?? ''),
                    ),
                  })
                }
              />
            ))
          ) : (
            <>
              <p>{x.choose}</p>
              <div className={css.chips}>
                {x[kind].map((name) => {
                  const i = position(name);
                  return (
                    <Button
                      key={name}
                      aria-pressed={i !== -1}
                      onClick={() => (i !== -1 ? remove(i) : add(name))}
                    >
                      {name}
                    </Button>
                  );
                })}
              </div>
              <form
                className={css.add}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (add(custom)) setCustom('');
                }}
              >
                <Field
                  label={x.custom[kind]}
                  maxLength={80}
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                />
                <Button type="submit">{x.add}</Button>
              </form>
              {entries.length > 0 && (
                <div>
                  <h3>
                    {x.chosen} · {entries.length}
                  </h3>
                  <div className={css.chips}>
                    {entries.map((e, i) => (
                      <Button
                        key={e.title}
                        aria-label={x.remove + e.title}
                        onClick={() => remove(i)}
                      >
                        {e.title} ×
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ))}
        {step === 2 &&
          (kind === 'mission' ? (
            <>
              <Field
                label={x.title}
                maxLength={80}
                hint={x.missionHint}
                value={entries[0]!.title}
                onChange={(e) => update(0, { title: e.target.value })}
              />
              <Textarea
                label={personal ? x.mission : x.ourMission}
                maxLength={1500}
                value={entries[0]!.meaning}
                onChange={(e) => update(0, { meaning: e.target.value })}
              />
            </>
          ) : (
            entries.map((entry, i) => (
              <fieldset key={entry.title} className={styles.fieldset}>
                <legend>{entry.title}</legend>
                {kind === 'value' && (
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={entry.important}
                      onChange={(e) =>
                        update(i, { important: e.target.checked })
                      }
                    />
                    {personal ? x.important : x.ourImportant}
                  </label>
                )}
                {fields(kind, personal).map(([field, label]) => (
                  <Textarea
                    key={field}
                    label={label}
                    maxLength={1500}
                    rows={2}
                    value={entry[field]}
                    onChange={(e) => update(i, { [field]: e.target.value })}
                  />
                ))}
              </fieldset>
            ))
          ))}
        {step === 3 && (
          <>
            <p className={css.summary}>
              {entries.map((e) => e.title).join(' · ')}
            </p>
            <Textarea
              label={personal ? x.reflect : x.groupReflect}
              maxLength={1500}
              value={data.reflection}
              onChange={(e) => setData({ ...data, reflection: e.target.value })}
            />
            <Textarea
              label={x.nextAction}
              maxLength={1500}
              value={data.nextAction}
              onChange={(e) => setData({ ...data, nextAction: e.target.value })}
            />
            <p className={styles.meta}>{x.finalHint}</p>
          </>
        )}
        {warning && (
          <div role="alert">
            <p>{warning}</p>
            {warning === x.conflict && (
              <Button onClick={() => void reload()}>{x.reload}</Button>
            )}
          </div>
        )}
        <div className={styles.actions}>
          {step > 1 && <Button onClick={() => move(-1)}>{x.prev}</Button>}
          <Button
            className={css.primary}
            onClick={() => (step === 3 ? void submit(true) : move(1))}
          >
            {step === 3 ? x.complete : x.next}
          </Button>
          <Button onClick={() => void submit(false)}>{x.pause}</Button>
          <button
            className={css.quiet}
            type="button"
            onClick={() => {
              if (window.confirm(x.confirmDiscard)) close();
            }}
          >
            {x.discard}
          </button>
        </div>
        {pending && <p role="status">{m.saving}</p>}
      </fieldset>
    </section>
  );
}
