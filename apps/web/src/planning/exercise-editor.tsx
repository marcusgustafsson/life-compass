import { ReflectionEditor } from './reflection-editor';
import { c } from './conversation-messages';
import { Hours, TimeComparison } from './exercise-time';
import { ExerciseGuide } from './exercise-guide';
import { useState, useRef, useEffect } from 'react';
import { Button, Field, Textarea, Select } from '@kompass/design-system';
import {
  exerciseEntry,
  weeklyHours,
  type TimeArea,
  type ExerciseEntry,
  type ExerciseInput,
  type ExerciseKind,
  type ClassicKind,
  isReflection,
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
  if (isReflection(kind)) return [];
  const prompts = {
    mission: {},
    value: x.valueFields,
    role: personal ? x.roleFields : x.groupRoleFields,
    time: personal ? x.timeFields : x.groupTimeFields,
    energy: personal ? x.energyFields : x.groupEnergyFields,
    ideal: personal
      ? x.idealFields
      : { ...x.idealFields, identity: x.ourSpace, rest: x.ourRest },
    future: personal ? x.futureFields : { ...x.futureFields, ...x.ourFuture },
  };
  return Object.entries(prompts[kind]) as [
    keyof Omit<
      ExerciseEntry,
      'important' | 'title' | 'wheel' | 'effect' | 'rating'
    >,
    string,
  ][];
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
export type EditorProps = {
  previous: ExerciseSession | undefined;
  groupName: string | null;
  kind: ExerciseKind;
  draft: ExerciseSession | undefined;
  timeAreas: TimeArea[];
  personal: boolean;
  audience: string;
  save: (input: ExerciseInput) => Promise<void>;
  close: () => void;
  reload: () => Promise<void>;
};

export function ExerciseEditor(props: EditorProps) {
  const kind = props.kind;
  return isReflection(kind) ? (
    <ReflectionEditor {...props} kind={kind} />
  ) : (
    <ClassicEditor {...props} kind={kind} />
  );
}
function ClassicEditor({
  kind,
  draft,
  timeAreas,
  personal,
  audience,
  save,
  close,
  reload,
}: EditorProps & { kind: ClassicKind }) {
  const [data, setData] = useState(() => begin(kind, draft));
  const { entries, step } = data;
  const conversation = !personal && kind === 'mission';
  const topic = entries[0];
  const [custom, setCustom] = useState('');
  const [warning, setWarning] = useState('');
  const [pending, setPending] = useState(false);
  const controls = useRef<HTMLFieldSetElement>(null);
  const [checkHours, setCheckHours] = useState(false);
  const invalidHours =
    kind === 'time' &&
    entries.some(
      (e) =>
        !weeklyHours.safeParse(e.hours ?? '').success ||
        !weeklyHours.safeParse(e.idealHours ?? '').success,
    );
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target =
      step === 1
        ? document.getElementById('exercise-heading')
        : heading.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }, [step]);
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
  function add(name: string, area?: TimeArea) {
    const title = name.trim();
    if (!title || position(title) >= 0 || entries.length >= 12) {
      setWarning(x.invalid);
      return;
    }
    setWarning('');
    const item = newEntry(title);
    if (area)
      item.wheel = {
        assessmentId: area.assessmentId,
        areaId: area.areaId,
        importance: area.importance,
        assessedOn: area.assessedOn,
      };
    const next = { ...data, entries: [...entries, item] };
    setData(next);
    return next;
  }
  function pendingEntry() {
    if (invalidHours) {
      setCheckHours(true);
      requestAnimationFrame(() =>
        controls.current
          ?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    if (!custom.trim()) return data;
    const next = add(custom);
    if (next) setCustom('');
    return next;
  }
  function move(delta: number) {
    const next = pendingEntry();
    if (!next) return;
    if (delta > 0 && !next.entries.length) {
      setWarning(x.notSelected);
      return;
    }
    if (step === 2 && delta > 0 && !next.entries[0]?.title.trim()) {
      setWarning(x.needTitle);
      return;
    }
    setWarning('');
    setData({ ...next, step: step + delta });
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
  const missionQuestions =
    kind === 'mission' &&
    step === 1 &&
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
    ));
  return (
    <section className={css.panel}>
      <div className={css.meter} tabIndex={-1} ref={heading}>
        {step > 1 && (
          <strong className={css.audience}>
            {conversation ? c.title : x.names[kind]} ·{' '}
            {personal ? x.onlyYou : conversation ? audience : x.wholeGroup}
          </strong>
        )}
        <span>{x.step(step)}</span>
        <progress max={3} value={step} aria-label={x.step(step)} />
      </div>
      <ExerciseGuide conversation={conversation} kind={kind} step={step} />
      {kind === 'time' && step === 2 && <p>{x.timeHelp}</p>}
      {kind === 'value' && step === 2 && <p>{x.importantHint}</p>}
      <fieldset ref={controls} disabled={pending} className={css.controls}>
        {step === 1 &&
          (kind === 'mission' ? (
            conversation ? (
              <>
                <Textarea
                  rows={2}
                  label={c.dream}
                  hint={c.listen}
                  maxLength={1500}
                  value={topic?.more ?? ''}
                  onChange={(e) => update(0, { more: e.target.value })}
                />
                <details
                  className={css.prompts}
                  open={data.questions.some((q) => q.trim()) || undefined}
                >
                  <summary>{c.extra}</summary>
                  <div>{missionQuestions}</div>
                </details>
              </>
            ) : (
              missionQuestions
            )
          ) : (
            <>
              <p>
                {kind === 'time'
                  ? timeAreas.length
                    ? x.fromWheel
                    : x.noWheel
                  : kind === 'ideal' || kind === 'future'
                    ? x.topics
                    : x.choose}
              </p>
              <div className={css.chips}>
                {kind === 'time' &&
                  timeAreas.map((area) => {
                    const i = position(area.title);
                    return (
                      <Button
                        key={area.areaId}
                        aria-pressed={
                          i !== -1 && entries[i]?.wheel?.areaId === area.areaId
                        }
                        disabled={
                          i !== -1 && entries[i]?.wheel?.areaId !== area.areaId
                        }
                        onClick={() =>
                          i !== -1 ? remove(i) : add(area.title, area)
                        }
                      >
                        {area.title}
                      </Button>
                    );
                  })}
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
              {kind !== 'ideal' && kind !== 'future' && (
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
              )}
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
              {conversation && topic?.more && (
                <p className={styles.text}>{topic.more}</p>
              )}
              <Field
                label={x.title}
                maxLength={80}
                hint={conversation ? c.titleHint : x.missionHint}
                value={entries[0]!.title}
                onChange={(e) => update(0, { title: e.target.value })}
              />
              <Textarea
                label={personal ? x.mission : x.ourMission}
                {...(conversation ? { hint: c.purpose } : {})}
                maxLength={1500}
                value={entries[0]!.meaning}
                onChange={(e) => update(0, { meaning: e.target.value })}
              />
            </>
          ) : (
            entries.map((entry, i) => (
              <fieldset key={entry.title} className={styles.fieldset}>
                <legend>{entry.title}</legend>
                {kind === 'time' && (
                  <>
                    <Hours
                      check={checkHours}
                      entry={entry}
                      patch={(patch) => update(i, patch)}
                    />
                    {weeklyHours.safeParse(entry.hours ?? '').success &&
                      weeklyHours.safeParse(entry.idealHours ?? '').success && (
                        <TimeComparison entry={entry} />
                      )}
                  </>
                )}
                {kind === 'energy' && (
                  <Select
                    label={x.effect}
                    value={entry.effect ?? ''}
                    onChange={(e) =>
                      update(i, {
                        effect: (e.target.value ||
                          undefined) as ExerciseEntry['effect'],
                      })
                    }
                  >
                    <option value="">{x.unknown}</option>
                    {Object.entries(x.effects).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </Select>
                )}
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
                {fields(kind, personal).map(([field, label]) =>
                  field === 'aspiration' ? (
                    <Field
                      key={field}
                      label={label}
                      hint={x.summaryHint}
                      maxLength={80}
                      value={entry.aspiration ?? ''}
                      onChange={(e) =>
                        update(i, { aspiration: e.target.value })
                      }
                    />
                  ) : (
                    <Textarea
                      key={field}
                      label={label}
                      maxLength={1500}
                      rows={2}
                      value={entry[field] ?? ''}
                      onChange={(e) => update(i, { [field]: e.target.value })}
                    />
                  ),
                )}
              </fieldset>
            ))
          ))}
        {step === 3 && (
          <>
            {kind === 'time' ? (
              entries.map((e) => (
                <div key={e.title}>
                  <strong>{e.title}</strong>
                  <TimeComparison entry={e} />
                </div>
              ))
            ) : (
              <p className={css.summary}>
                {entries.map((e) => e.title).join(' · ')}
              </p>
            )}
            {conversation && (
              <>
                <p>{c.optional}</p>
                <Field
                  label={c.priority}
                  hint={c.choose}
                  maxLength={80}
                  value={topic?.aspiration ?? ''}
                  onChange={(e) => update(0, { aspiration: e.target.value })}
                />
                <Textarea
                  rows={2}
                  label={c.wait}
                  maxLength={1500}
                  value={topic?.less ?? ''}
                  onChange={(e) => update(0, { less: e.target.value })}
                />
              </>
            )}
            {(!conversation || data.reflection || draft?.reflection) && (
              <Textarea
                label={personal ? x.reflect : x.groupReflect}
                maxLength={1500}
                value={data.reflection}
                onChange={(e) =>
                  setData({ ...data, reflection: e.target.value })
                }
              />
            )}
            <Textarea
              label={conversation ? c.first : x.nextAction}
              maxLength={1500}
              value={data.nextAction}
              onChange={(e) => setData({ ...data, nextAction: e.target.value })}
            />
            {conversation && (
              <Textarea
                rows={2}
                label={c.follow}
                hint={c.followHint}
                maxLength={1500}
                value={topic?.progress ?? ''}
                onChange={(e) => update(0, { progress: e.target.value })}
              />
            )}
            <p className={styles.meta}>
              {conversation ? c.history : x.completeHint}
            </p>
          </>
        )}
        <p className={styles.meta}>{step === 3 ? x.pauseHint : x.savingHint}</p>
        {checkHours && invalidHours && <p role="alert">{x.invalidHours}</p>}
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
