import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Select } from '@kompass/design-system';
import { groupDetailSchema, type Session } from '@kompass/contracts/accounts';
import {
  definitions,
  directExercise,
  directExercises,
  projectAnswers,
  availableAnswers,
  conversationKeys,
  type DirectExercise,
  type DirectExerciseInput,
  type ExerciseSession,
} from '@kompass/contracts/exercises';
import { z } from 'zod';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation } from '../account/revalidation';
import { selectorLabel, type WorkspaceView } from '../workspace-navigation';
import { ReadError, SaveForm, styles } from './shared';
import { sharingMessages as s } from './messages';
import { x } from './exercise-messages';
import { names, prompts, r } from './reflection-messages';
import css from './exercise.module.css';

type Rating = { title: string; rating?: number | undefined };
type Projection = DirectExercise['fields'];
type Field = DirectExerciseInput['fields'][number];
const label = (key: string, version: 1) =>
  prompts[version][key as keyof (typeof prompts)[1]];
const readOptions = {
  retry: false,
  networkMode: 'always',
  refetchOnReconnect: 'always',
  gcTime: 0,
} as const;
function point(i: number, distance: number) {
  const angle = (i * Math.PI) / 4;
  return {
    x: 120 + distance * Math.sin(angle),
    y: 120 - distance * Math.cos(angle),
  };
}
export function RatingTable({
  left,
  leftName,
  right,
  rightName,
  version,
}: {
  left: Rating[];
  leftName: string;
  right?: Rating[];
  rightName?: string;
  version: 1;
}) {
  const rows = definitions[version].relationship.map((key) => ({
    title: label(key, version),
    a: left.find((row) => row.title === key)?.rating,
    b: right?.find((row) => row.title === key)?.rating,
  }));
  return (
    <div className={css.comparison}>
      <div>
        <svg className={css.wheel} viewBox="0 0 240 240" aria-hidden="true">
          {[2, 4, 6, 8, 10].map((n) => (
            <circle
              key={n}
              cx="120"
              cy="120"
              r={n * 9}
              fill="none"
              stroke="currentColor"
              opacity=".23"
            />
          ))}
          {rows.map(({ title, a, b }, i) => {
            const tip = point(i, 90),
              marker = point(i, 107),
              first = point(i, (a ?? 0) * 9),
              second = point(i, (b ?? 0) * 9);
            return (
              <g key={title}>
                <line
                  x1="120"
                  y1="120"
                  x2={tip.x}
                  y2={tip.y}
                  stroke="currentColor"
                  opacity=".28"
                />
                <text
                  {...marker}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="currentColor"
                  fontSize="12"
                >
                  {i + 1}
                </text>
                {a && (
                  <circle cx={first.x} cy={first.y} r="4" fill="currentColor" />
                )}
                {b && (
                  <rect
                    x={second.x - 6}
                    y={second.y - 6}
                    width="12"
                    height="12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                )}
              </g>
            );
          })}
        </svg>
        <p className={styles.meta}>
          {r.legend}{' '}
          {right && (
            <>
              {r.legendMine} · {leftName}. {r.legendOther} · {rightName}.
            </>
          )}
        </p>
      </div>
      <div>
        <table className={css.ratings}>
          <caption>{right ? r.compare : r.chart}</caption>
          <thead>
            <tr>
              <th scope="col">{r.area}</th>
              <th scope="col">{leftName}</th>
              {right && <th scope="col">{rightName}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ title, a, b }, i) => (
              <tr key={title}>
                <th scope="row">
                  {i + 1} · {title}
                </th>
                <td>{a ?? '–'}</td>
                {right && <td>{b ?? '–'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {right && <p className={styles.meta}>{r.gap}</p>}
      </div>
    </div>
  );
}
function showField(key: string, field: Field['field'], version: 1) {
  const prompt = conversationKeys[version].find((k) => k === key);
  return (
    (prompt
      ? r[prompt === 'thanks' ? 'ownThanks' : prompt]
      : label(key, version)) +
    ' · ' +
    r[field]
  );
}
function Answers({ fields, version }: { fields: Projection; version: 1 }) {
  return (
    <>
      {fields.map(({ key, field, value }) => (
        <p className={styles.text} key={key + field}>
          <strong>{showField(key, field, version)}</strong> · {value}
        </p>
      ))}
    </>
  );
}
export function ShareAnswers({
  session,
  view,
  saved,
}: {
  session: Session;
  view: WorkspaceView;
  saved: ExerciseSession;
}) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState('');
  const [who, setWho] = useState('');
  const [fields, setFields] = useState<Field[]>([]);
  const [preview, setPreview] = useState(false);
  const [done, setDone] = useState(false);
  const actor = session.user!;
  const groups = view.available.filter((g) => g.kind === 'group');
  const dest = groups.find((g) => g.id === group);
  const members = useQuery({
    ...readOptions,
    queryKey: ['exercise-recipients', actor.id, dest?.groupId],
    enabled: !!dest && open && !done,
    queryFn: ({ signal }) =>
      api('/api/groups/' + dest!.groupId, groupDetailSchema, undefined, signal),
  });
  if (done) return <p role="status">{r.sent}</p>;
  const options = availableAnswers(saved).map(({ key, field }) => ({
    key,
    field,
  }));
  if (!options.length) return null;
  if (!open) return <Button onClick={() => setOpen(true)}>{r.share}</Button>;
  if (view.loading) return <Loading />;
  if (view.error)
    return (
      <ReadError error={view.error} retry={() => void view.choices.refetch()} />
    );
  if (!groups.length) return <p>{x.noGroups}</p>;
  const people =
    members.data?.members.filter((m) => m.userId !== actor.id) ?? [];
  const member = people.find((m) => m.userId === who);
  const display = (person: (typeof people)[number]) =>
    people.some(
      (m) => m.userId !== person.userId && m.displayName === person.displayName,
    )
      ? person.displayName + ' · ' + person.userId
      : person.displayName;
  const version = saved.definitionVersion!;
  if (preview && dest && member && !members.error && !members.isFetching) {
    const body: DirectExerciseInput = {
      destinationWorkspaceId: dest.id,
      recipientId: member.userId,
      expectedAuthorName: actor.displayName,
      expectedRecipientName: member.displayName,
      fields,
    };
    return (
      <section className={css.panel} aria-label={r.preview}>
        <h2>{r.preview}</h2>
        <strong>
          {r.only} {display(member)}
        </strong>
        <p>
          {r.from} {actor.displayName} · {r.inGroup}{' '}
          {selectorLabel(dest, groups)} · {x.names[saved.kind]}
        </p>
        <Answers fields={projectAnswers(saved, fields)} version={version} />
        <SaveForm
          label={r.confirm}
          action={async () => {
            await api(
              '/api/workspaces/' +
                actor.personalWorkspaceId +
                '/exercises/' +
                saved.id +
                '/direct',
              directExercise,
              { method: 'POST', csrf: session.csrfToken, body },
            );
            setDone(true);
          }}
          reload={async () => {
            setPreview(false);
            await members.refetch();
          }}
          secondary={
            <Button type="button" onClick={() => setPreview(false)}>
              {s.back}
            </Button>
          }
        />
      </section>
    );
  }
  return (
    <section className={css.panel}>
      <h2>{r.share}</h2>
      <p>{r.shareIntro}</p>
      <Select
        label={s.group}
        value={group}
        onChange={(event) => {
          setGroup(event.target.value);
          setWho('');
          setFields([]);
          setPreview(false);
        }}
      >
        <option value="">{s.chooseGroup}</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {selectorLabel(g, groups)}
          </option>
        ))}
      </Select>
      {dest &&
        (members.error ? (
          <ReadError
            error={members.error}
            retry={() => void members.refetch()}
          />
        ) : members.isFetching ? (
          <Loading />
        ) : (
          <Select
            label={r.recipient}
            value={who}
            onChange={(e) => {
              setWho(e.target.value);
              setFields([]);
              setPreview(false);
            }}
          >
            <option value="">{r.choose}</option>
            {people.map((m) => (
              <option key={m.userId} value={m.userId}>
                {display(m)}
              </option>
            ))}
          </Select>
        ))}
      {member &&
        dest &&
        !members.error &&
        options.map((option) => {
          const matches = (f: Field) =>
            option.key === f.key && option.field === f.field;
          return (
            <label className={styles.check} key={option.key + option.field}>
              <input
                type="checkbox"
                checked={fields.some(matches)}
                onChange={(e) => {
                  setPreview(false);
                  setFields(
                    e.target.checked
                      ? [...fields, option]
                      : fields.filter((f) => !matches(f)),
                  );
                }}
              />
              {showField(option.key, option.field, version)}
            </label>
          );
        })}
      <div className={styles.actions}>
        <Button
          disabled={
            !dest ||
            !member ||
            !fields.length ||
            !!members.error ||
            members.isFetching
          }
          onClick={() => setPreview(true)}
        >
          {r.showPreview}
        </Button>
        <Button
          onClick={() => {
            setOpen(false);
            setPreview(false);
            setGroup('');
            setWho('');
            setFields([]);
          }}
        >
          {x.cancel}
        </Button>
      </div>
    </section>
  );
}
type Context = { session: Session; id: string; relationship: boolean };
export function Perspectives(props: Context) {
  const [open, setOpen] = useState(false);
  return (
    <section className={css.panel}>
      <p>
        {props.id === props.session.user!.personalWorkspaceId
          ? r.disclosure
          : r.receivedPrivacy}
      </p>
      <Button aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? r.hide : r.reveal}
      </Button>
      {open && <LiveCopies {...props} />}
    </section>
  );
}
function LiveCopies({ session, id, relationship }: Context) {
  const actor = session.user!;
  const query = useQuery({
    ...readOptions,
    queryKey: ['exercise-direct', actor.id, id],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + id + '/exercises/direct',
        directExercises,
        undefined,
        signal,
      ),
    refetchInterval: 15000,
  });
  const refresh = async () => {
    await query.refetch();
  };
  if (query.error)
    return <ReadError error={query.error} retry={() => void refresh()} />;
  if (!query.data) return <Loading />;
  const copies = query.data.copies.filter(
    (c) => (c.kind === 'relationship') === relationship,
  );
  const mine = copies.filter((c) => c.authorId === actor.id);
  const received = copies.filter((c) => c.recipientId === actor.id);
  return (
    <>
      <Revalidation pending={query.isFetching} reserveSpace fallback={<></>}>
        {id !== actor.personalWorkspaceId &&
          (received.length ? (
            <Incoming received={received} mine={mine} />
          ) : (
            <p role="status">{r.none}</p>
          ))}
        {id === actor.personalWorkspaceId && (
          <>
            <h2>{r.mine}</h2>
            {!mine.length && <p>{r.noneSent}</p>}
            {mine.map((c) => (
              <article key={c.id} className={styles.row}>
                <h3>
                  {names[c.kind]} · {r.only} {c.recipientName}
                </h3>
                <p>
                  {c.destinationName} ·{' '}
                  {new Date(c.publishedAt).toLocaleString('sv-SE')}
                </p>
                <Answers fields={c.fields} version={c.definitionVersion} />
                <SaveForm
                  label={x.revoke}
                  action={async () => {
                    await api(
                      '/api/direct-exercises/' + c.id + '/revoke',
                      z.object({ ok: z.boolean() }),
                      { method: 'POST', csrf: session.csrfToken, body: {} },
                    );
                    await refresh();
                  }}
                />
              </article>
            ))}
          </>
        )}
      </Revalidation>
      <Button onClick={() => void refresh()}>{r.refresh}</Button>
    </>
  );
}
function ratings(copy: DirectExercise) {
  return copy.fields.flatMap((f) =>
    typeof f.value === 'number' ? [{ title: f.key, rating: f.value }] : [],
  );
}
function Incoming({
  received,
  mine,
}: {
  received: DirectExercise[];
  mine: DirectExercise[];
}) {
  const [selected, setSelected] = useState(received[0]!.id);
  const [own, setOwn] = useState<string>();
  const other = received.find((c) => c.id === selected);
  const matching = mine.filter(
    (c) =>
      c.recipientId === other?.authorId &&
      c.kind === other.kind &&
      c.definitionVersion === other.definitionVersion &&
      ratings(c).length,
  );
  const ours =
    own === undefined ? matching[0] : matching.find((c) => c.id === own);
  const option = (c: DirectExercise, i: number) => (
    <option value={c.id} key={c.id}>
      {i + 1} · {c.authorName} · {names[c.kind]} ·{' '}
      {new Date(c.publishedAt).toLocaleString('sv-SE')}
    </option>
  );
  return (
    <div className={css.page}>
      <Select
        label={r.incoming}
        value={other?.id ?? ''}
        onChange={(e) => {
          setSelected(e.target.value);
          setOwn(undefined);
        }}
      >
        {!other && <option value="">{r.chooseCopy}</option>}
        {received.map(option)}
      </Select>
      {other &&
        (other.kind === 'relationship' && ratings(other).length ? (
          <>
            {matching.length > 0 && (
              <Select
                label={r.ownCopy}
                value={ours?.id ?? ''}
                onChange={(e) => setOwn(e.target.value)}
              >
                <option value="">{r.noChoice}</option>
                {matching.map(option)}
              </Select>
            )}
            {ours ? (
              <RatingTable
                version={other.definitionVersion}
                left={ratings(ours)}
                leftName={r.me}
                right={ratings(other)}
                rightName={other.authorName}
              />
            ) : (
              <>
                <p>{r.noMatch}</p>
                <RatingTable
                  version={other.definitionVersion}
                  left={ratings(other)}
                  leftName={other.authorName}
                />
              </>
            )}
            <Answers
              fields={other.fields.filter((f) => f.field === 'text')}
              version={other.definitionVersion}
            />
          </>
        ) : (
          <Answers fields={other.fields} version={other.definitionVersion} />
        ))}
    </div>
  );
}
