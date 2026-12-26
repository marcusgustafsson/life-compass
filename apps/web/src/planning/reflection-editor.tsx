import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button, Select, Textarea } from '@kompass/design-system';
import {
  definitions,
  conversationKeys,
  exerciseEntry,
  exerciseInput,
  reflectionKind,
  type ExerciseInput,
  type ExerciseSession,
  type ReflectionKind,
} from '@kompass/contracts/exercises';
import type { Session } from '@kompass/contracts/accounts';
import { selectorLabel, type WorkspaceView } from '../workspace-navigation';
import { ApiError } from '../account/api';
import { Icon } from '../ui/icon';
import { m } from './messages';
import { x } from './exercise-messages';
import { names, r, introductions, prompts } from './reflection-messages';
import { RatingTable, ShareAnswers } from './perspectives';
import type { EditorProps } from './exercise-editor';
import { WheelStep } from './wheel-step';
import { styles } from './shared';
import css from './exercise.module.css';

type Catalog = {
  sessions: ExerciseSession[];
  start: (kind: ReflectionKind) => void;
};
type Context = { view: WorkspaceView; session: Session };

export function ReflectionCards({
  sessions,
  start,
  id,
}: Catalog & { id: string }) {
  return (
    <section id="reflections" className={css.section}>
      <h2>{r.catalog}</h2>
      <div className={css.cards}>
        {reflectionKind.options.map((kind) => {
          const draft = sessions.find((s) => !s.completedAt && s.kind === kind);
          return (
            <section key={kind} className={css.tile}>
              <Icon name={kind === 'relationship' ? 'heart' : 'compass'} />
              <h3>{names[kind]}</h3>
              <p>{introductions[kind]}</p>
              {kind === 'relationship' ? (
                <Link
                  className={css.quiet}
                  to={'/workspaces/' + id + '/relationship'}
                >
                  {r.title}
                </Link>
              ) : (
                <Button onClick={() => start(kind)}>
                  {(draft ? x.resume : x.start) +
                    names[kind].toLocaleLowerCase('sv-SE')}
                  <Icon name="arrow" />
                </Button>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
export function RelationshipHome({
  sessions,
  start,
  session,
  view,
  personal,
}: Catalog & Context & { personal: boolean }) {
  const draft = sessions.find(
    (s) => s.kind === 'relationship' && !s.completedAt,
  );
  const [question, setQuestion] = useState(0);
  const previous = sessions.find(
    (s) => s.kind === 'relationship' && s.completedAt && s.nextAction.trim(),
  );
  const groups = view.available.filter((g) => g.kind === 'group');
  return (
    <>
      <section className={css.conversation}>
        <h2 className={css.summary}>{r.conversation}</h2>
        <p>{personal ? r.personalIntro : r.jointIntro}</p>
        <Button className={css.primary} onClick={() => start('relationship')}>
          {draft ? r.resume : personal ? r.start : r.together}
          <Icon name="arrow" />
        </Button>
        {personal ? (
          groups.length > 0 && (
            <div className={styles.actions}>
              <span>{r.yourGroups}</span>
              {groups.map((g) => (
                <Link key={g.id} to={'/workspaces/' + g.id + '/relationship'}>
                  {selectorLabel(g, view.available)}
                </Link>
              ))}
            </div>
          )
        ) : (
          <Link
            to={
              '/workspaces/' +
              session.user!.personalWorkspaceId +
              '/relationship'
            }
          >
            {r.mySpace}
          </Link>
        )}
      </section>
      {previous && (
        <section className={css.panel}>
          <h2>{r.previous}</h2>
          <p>{previous.nextAction}</p>
          <p>{r.follow}</p>
        </section>
      )}
      <section className={css.conversation} aria-label={r.question}>
        <h2>{r.question}</h2>
        <p aria-live="polite" className={css.summary}>
          {r.talk[question]}
        </p>
        <div className={styles.actions}>
          <Button onClick={() => setQuestion((question + 1) % r.talk.length)}>
            {r.nextQuestion}
          </Button>
          {view.destination && (
            <Link to={'/workspaces/' + view.destination.id + '/calendar'}>
              {r.calendar}
            </Link>
          )}
        </div>
      </section>
    </>
  );
}
function conversationLabels(personal: boolean) {
  return conversationKeys[1].map((key) =>
    key === 'thanks' && personal ? r.ownThanks : r[key],
  );
}
function begin(kind: ReflectionKind, draft?: ExerciseSession): ExerciseInput {
  if (draft)
    return {
      kind,
      id: draft.id,
      definitionVersion: draft.definitionVersion ?? 1,
      expectedVersion: draft.version,
      questions: draft.questions,
      entries: draft.entries,
      reflection: draft.reflection,
      nextAction: draft.nextAction,
      step: draft.step,
      complete: false,
    };
  return {
    kind,
    definitionVersion: 1,
    expectedVersion: 0,
    questions: [],
    entries: definitions[1][kind].map((title) =>
      exerciseEntry.parse({ title }),
    ),
    reflection: '',
    nextAction: '',
    step: 1,
    complete: false,
  };
}
export function ReflectionEditor({
  kind,
  draft,
  previous,
  personal,
  groupName,
  close,
  reload,
  save,
}: EditorProps & { kind: ReflectionKind }) {
  const [data, setData] = useState(() => begin(kind, draft));
  const [consent, setConsent] = useState('');
  const [warning, setWarning] = useState('');
  const [pending, setPending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { step, entries } = data;
  const relation = kind === 'relationship';
  const review = step === 3;
  const promptsForVersion = prompts[data.definitionVersion ?? 1];
  const ready = personal || (!!groupName && consent === groupName);
  const split = relation ? 4 : 2;
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  function edit(
    index: number,
    change: { meaning: string } | { rating: number | undefined },
  ) {
    setData({
      ...data,
      entries: entries.map((entry, i) =>
        i === index ? { ...entry, ...change } : entry,
      ),
    });
    setWarning('');
  }
  async function submit(complete: boolean) {
    if (!ready || pending) return;
    const payload = exerciseInput.safeParse({ ...data, complete });
    if (!payload.success) {
      setWarning(r.empty);
      return;
    }
    setPending(true);
    setWarning('');
    try {
      await save(payload.data);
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
    <div className={css.page}>
      <h2 tabIndex={-1} ref={heading} className={css.summary}>
        {x.step(step)} · {review ? r.review : introductions[kind]}
      </h2>
      <fieldset className={css.controls} disabled={pending}>
        {!review && (
          <>
            <p>
              {r.optional} {r.scale}
            </p>
            <div className={css.cards}>
              {definitions[data.definitionVersion ?? 1][kind].map((key, i) => {
                if ((step === 1) !== i < split) return null;
                const entry = entries[i]!;
                const label = promptsForVersion[key];
                return (
                  <div key={key} className={css.panel}>
                    <h3>{label}</h3>
                    <Select
                      label={label + ' · ' + r.rating}
                      value={entry.rating ?? ''}
                      onChange={(e) =>
                        edit(i, {
                          rating: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        })
                      }
                    >
                      <option value="">{r.skip}</option>
                      {Array.from({ length: 10 }, (_, i) => (
                        <option value={i + 1} key={i}>
                          {i + 1}
                        </option>
                      ))}
                    </Select>
                    <Textarea
                      label={label + ' · ' + r.text}
                      rows={2}
                      maxLength={1500}
                      value={entry.meaning}
                      onChange={(e) => edit(i, { meaning: e.target.value })}
                    />
                  </div>
                );
              })}
            </div>
            {relation &&
              step === 2 &&
              conversationLabels(personal).map((question, index, labels) => (
                <Textarea
                  key={question}
                  label={question}
                  rows={2}
                  maxLength={1500}
                  value={data.questions[index] ?? ''}
                  onChange={(event) =>
                    setData({
                      ...data,
                      questions: labels.map((_, i) =>
                        i === index
                          ? event.target.value
                          : (data.questions[i] ?? ''),
                      ),
                    })
                  }
                />
              ))}
          </>
        )}
        {review && (
          <>
            <Answers data={data} personal={personal} />
            {previous?.nextAction && (
              <div className={css.conversation}>
                <strong>{r.previous}</strong>
                <p>{previous.nextAction}</p>
                <p>{r.follow}</p>
              </div>
            )}
            <Textarea
              label={personal ? r.reflection : r.jointReflection}
              rows={3}
              maxLength={1500}
              value={data.reflection}
              onChange={(e) => setData({ ...data, reflection: e.target.value })}
            />
            <Textarea
              label={r.step}
              rows={2}
              maxLength={1500}
              value={data.nextAction}
              onChange={(e) => setData({ ...data, nextAction: e.target.value })}
            />
          </>
        )}
        {!personal && groupName && (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={ready}
              onChange={(e) => setConsent(e.target.checked ? groupName : '')}
            />
            {r.ack(groupName)}
          </label>
        )}
        {warning && <p role="alert">{warning}</p>}
        <div className={styles.actions}>
          {step > 1 && (
            <Button onClick={() => setData({ ...data, step: step - 1 })}>
              {x.prev}
            </Button>
          )}
          {review ? (
            <Button
              className={css.primary}
              disabled={!ready}
              onClick={() => void submit(true)}
            >
              {r.end}
            </Button>
          ) : (
            <Button
              className={css.primary}
              onClick={() => setData({ ...data, step: step + 1 })}
            >
              {x.next}
            </Button>
          )}
          <Button disabled={!ready} onClick={() => void submit(false)}>
            {x.pause}
          </Button>
          {warning === x.conflict && (
            <Button onClick={() => void reload()}>{x.reload}</Button>
          )}
          <Button onClick={close}>{x.cancel}</Button>
        </div>
      </fieldset>
    </div>
  );
}

function Answers({
  data,
  personal,
}: {
  data: ExerciseInput | ExerciseSession;
  personal: boolean;
}) {
  const labels = conversationLabels(personal);
  const version = data.definitionVersion ?? 1;
  return (
    <>
      {data.kind === 'relationship' && data.entries.some((e) => e.rating) && (
        <RatingTable
          version={version}
          left={data.entries}
          leftName={personal ? r.own : r.joint}
        />
      )}
      {data.entries.map((entry) => {
        const label =
          prompts[version][entry.title as keyof (typeof prompts)[1]];
        return entry.meaning.trim() ||
          (data.kind !== 'relationship' && entry.rating) ? (
          <div className={styles.row} key={entry.title}>
            <strong>{label}</strong>
            {data.kind !== 'relationship' && entry.rating && (
              <p>{entry.rating} / 10</p>
            )}
            <p className={styles.text}>{entry.meaning}</p>
          </div>
        ) : null;
      })}
      {data.questions.map(
        (answer, i) =>
          answer.trim() && (
            <div className={styles.row} key={i}>
              <strong>{labels[i]}</strong>
              <p className={styles.text}>{answer}</p>
            </div>
          ),
      )}
    </>
  );
}
export function ReflectionResult({
  saved,
  kind,
  view,
  session,
  id,
  close,
}: Context & {
  saved: ExerciseSession;
  kind: ReflectionKind;
  id: string;
  close: () => void;
}) {
  const personal = id === session.user!.personalWorkspaceId;
  return (
    <>
      <section className={css.panel}>
        <h2>
          {names[kind]} ·{' '}
          {new Date(saved.completedAt!).toLocaleDateString('sv-SE')}
        </h2>
        <Answers data={saved} personal={personal} />
        {saved.reflection && (
          <div>
            <strong>{personal ? r.reflection : r.jointReflection}</strong>
            <p className={styles.text}>{saved.reflection}</p>
          </div>
        )}
        {saved.nextAction && (
          <div>
            <strong>{r.step}</strong>
            <p className={styles.text}>{saved.nextAction}</p>
          </div>
        )}
      </section>
      {saved.nextAction.trim() && view.destination?.id === id && (
        <WheelStep
          workspace={view.destination}
          session={session}
          step={saved.nextAction}
        />
      )}
      {personal && <ShareAnswers session={session} view={view} saved={saved} />}
      <Button onClick={close}>
        {kind === 'relationship' ? r.return : x.all}
      </Button>
    </>
  );
}
