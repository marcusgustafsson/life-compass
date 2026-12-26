import { ReflectionResult } from './reflection-editor';
import { WheelStep } from './wheel-step';
import { c } from './conversation-messages';
import { ConversationGoal } from './conversation-goal';
import { TimeComparison } from './exercise-time';
import { Link } from 'react-router';
import { useState } from 'react';
import { Button, Select } from '@kompass/design-system';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { compassItem, compassSchema } from '@kompass/contracts/planning';
import {
  exerciseCopy,
  isReflection,
  publishedResult,
  type ExerciseSession,
} from '@kompass/contracts/exercises';
import type { Session } from '@kompass/contracts/accounts';
import type { WorkspaceView } from '../workspace-navigation';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { SaveForm, styles, ReadError } from './shared';
import { missionKey } from './mission';
import { questions, fields } from './exercise-editor';
import { x } from './exercise-messages';
import css from './exercise.module.css';

type Props = { saved: ExerciseSession; session: Session; id: string };
function Transfer({ saved, session, id }: Props) {
  const actor = session.user!.id;
  const client = useQueryClient();
  const key = ['compass', actor, id],
    url = '/api/workspaces/' + id + '/compass';
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api(url, compassSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
  });
  const [confirm, setConfirm] = useState<number>();
  const [done, setDone] = useState<number>();
  if (query.error)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data || query.isFetching) return <Loading />;
  const active = query.data.items.filter(
    (item) => item.kind === saved.kind && !item.archived,
  );
  const mission = saved.kind === 'mission' ? active[0] : undefined;
  const refresh = async () => {
    setConfirm(undefined);
    await Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({
        queryKey: missionKey({ actor, workspace: id }),
      }),
    ]);
  };
  return (
    <section className={css.panel}>
      <h2>{x.transfer}</h2>
      <p>
        {saved.kind === 'mission' && id !== session.user!.personalWorkspaceId
          ? c.transfer
          : x.transferHint}
      </p>
      {saved.entries.map((entry, i) => {
        const applied = mission
          ? mission.title === entry.title &&
            mission.description === entry.meaning
          : active.some(
              (item) =>
                item.title.toLocaleLowerCase('sv-SE') ===
                entry.title.toLocaleLowerCase('sv-SE'),
            );
        if (applied)
          return (
            <p key={i}>
              {entry.title} · {x.already}
            </p>
          );
        if (mission && confirm !== mission.version)
          return (
            <Button key={i} onClick={() => setConfirm(mission.version)}>
              {x.update}
            </Button>
          );
        return (
          <SaveForm
            key={i}
            label={mission ? x.confirm : x.apply(entry.title)}
            reload={refresh}
            secondary={
              mission ? (
                <Button onClick={() => setConfirm(undefined)}>
                  {x.cancel}
                </Button>
              ) : undefined
            }
            action={async () => {
              const data = {
                kind: saved.kind,
                title: entry.title,
                description: entry.meaning,
                desired: mission?.desired ?? entry.identity,
                principles: mission?.principles ?? entry.action,
              };
              await api(url + (mission ? '/' + mission.id : ''), compassItem, {
                method: 'POST',
                csrf: session.csrfToken,
                body: mission
                  ? {
                      ...data,
                      archived: false,
                      expectedVersion: mission.version,
                    }
                  : data,
              });
              setDone(i);
              await refresh();
            }}
          >
            {mission && (
              <>
                <h3>{x.existing}</h3>
                <p>{mission.title}</p>
                <p className={styles.text}>{mission.description}</p>
                <p>{x.replaces}</p>
              </>
            )}
          </SaveForm>
        );
      })}
      {done !== undefined && <p role="status">{x.applied}</p>}
    </section>
  );
}

function Share({
  saved,
  session,
  id,
  view,
  refresh,
}: Props & { view: WorkspaceView; refresh: () => Promise<void> }) {
  const [open, setOpen] = useState(false),
    [chosen, setChosen] = useState<number[]>([]),
    [group, setGroup] = useState(''),
    [preview, setPreview] = useState(false),
    [done, setDone] = useState(false);
  const groups = view.available.filter((g) => g.kind === 'group');
  const dest = groups.find((g) => g.id === group);
  if (done) return <p role="status">{x.published}</p>;
  if (!open) return <Button onClick={() => setOpen(true)}>{x.share}</Button>;
  if (view.loading) return <Loading />;
  if (!groups.length) return <p>{x.noGroups}</p>;
  const author = session.user!.displayName;
  const label = (index: number) =>
    publishedResult(saved.kind, saved.entries[index]!);
  if (preview && dest)
    return (
      <section className={css.panel} aria-label={x.previewTitle}>
        <h2>{x.previewTitle}</h2>
        <p>
          {author} · {dest.name} · {x.names[saved.kind]}
        </p>
        {chosen.map((i) => (
          <p key={i} className={styles.text}>
            {label(i)}
          </p>
        ))}
        <p>{x.scope}</p>
        <SaveForm
          label={x.publish}
          secondary={
            <Button onClick={() => setPreview(false)}>{x.edit}</Button>
          }
          reload={async () => {
            setPreview(false);
            await view.choices.refetch();
          }}
          action={async () => {
            await api(
              '/api/workspaces/' + id + '/exercises/' + saved.id + '/share',
              exerciseCopy,
              {
                method: 'POST',
                csrf: session.csrfToken,
                body: {
                  indexes: chosen,
                  destinationWorkspaceId: dest.id,
                  expectedAuthorName: author,
                },
              },
            );
            setDone(true);
            await refresh();
          }}
        />
      </section>
    );
  return (
    <section className={css.panel}>
      <h2>{x.share}</h2>
      <Select
        label={x.destination}
        value={group}
        onChange={(e) => setGroup(e.target.value)}
      >
        <option value="">{x.destination}</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name} · {g.id.slice(0, 8)}
          </option>
        ))}
      </Select>
      <p>
        {saved.kind === 'mission'
          ? x.missionShare
          : saved.kind === 'future'
            ? x.futureShare
            : x.shareHint}
      </p>
      {saved.entries.map((entry, i) => (
        <label className={styles.check} key={entry.title}>
          <input
            type="checkbox"
            checked={chosen.includes(i)}
            onChange={(event) =>
              setChosen(
                event.target.checked
                  ? [...chosen, i]
                  : chosen.filter((j) => j !== i),
              )
            }
          />
          <span className={styles.text}>{label(i)}</span>
        </label>
      ))}
      <div className={styles.actions}>
        <Button
          disabled={!dest || !chosen.length}
          onClick={() => setPreview(true)}
        >
          {x.preview}
        </Button>
        <Button onClick={() => setOpen(false)}>{x.cancel}</Button>
      </div>
    </section>
  );
}
function Answer({ label, value }: { label: string; value: string }) {
  return value.trim() ? (
    <div>
      <strong>{label}</strong>
      <p className={styles.text}>{value}</p>
    </div>
  ) : null;
}
export function ExerciseResult(
  props: Props & {
    view: WorkspaceView;
    refresh: () => Promise<void>;
    close: () => void;
  },
) {
  const { saved, session, id } = props;
  const personal = session.user!.personalWorkspaceId === id;
  if (isReflection(saved.kind))
    return <ReflectionResult {...props} kind={saved.kind} />;
  const sharedMission = !personal && saved.kind === 'mission';
  const topic = sharedMission ? saved.entries[0] : undefined;
  return (
    <>
      <section className={css.panel}>
        <h2>
          {sharedMission ? c.title : x.names[saved.kind]} ·{' '}
          {new Date(saved.completedAt!).toLocaleDateString('sv-SE')}
        </h2>
        {topic && <Answer label={c.dream} value={topic.more ?? ''} />}
        {saved.questions.map((answer, i) => (
          <Answer key={i} label={questions(personal)[i]!} value={answer} />
        ))}
        {saved.entries.map((entry) => (
          <div key={entry.title} className={styles.row}>
            <h3 className={css.summary}>{entry.title}</h3>
            {saved.kind === 'time' && <TimeComparison entry={entry} />}
            {saved.kind === 'energy' && entry.effect && (
              <Answer label={x.effect} value={x.effects[entry.effect]} />
            )}
            {entry.important && (
              <p>{personal ? x.important : x.ourImportant}</p>
            )}
            {saved.kind === 'mission' ? (
              <p className={styles.text}>{entry.meaning}</p>
            ) : (
              fields(saved.kind, personal).map(([field, label]) => (
                <Answer key={field} label={label} value={entry[field] ?? ''} />
              ))
            )}
          </div>
        ))}
        <Answer
          label={personal ? x.reflect : x.groupReflect}
          value={saved.reflection}
        />
        {topic && (
          <>
            <Answer label={c.priority} value={topic.aspiration ?? ''} />
            <Answer label={c.wait} value={topic.less ?? ''} />
          </>
        )}
        <Answer
          label={sharedMission ? c.first : x.nextAction}
          value={saved.nextAction}
        />
        {topic && <Answer label={c.follow} value={topic.progress} />}
      </section>
      {['mission', 'role', 'value'].includes(saved.kind) && (
        <Transfer {...props} />
      )}
      {topic?.aspiration && (
        <ConversationGoal
          key={saved.id}
          priority={topic.aspiration}
          mission={topic.title}
          first={saved.nextAction}
          id={id}
          session={session}
        />
      )}
      {saved.kind === 'future' && saved.entries.some((e) => e.aspiration) && (
        <section className={css.panel}>
          <p>{x.planning}</p>
          <div className={styles.actions}>
            <Link
              to={'/workspaces/' + id + '/year/' + new Date().getFullYear()}
            >
              {x.year}
            </Link>
            <Link to={'/workspaces/' + id + '/goals'}>{x.goals}</Link>
          </div>
        </section>
      )}
      {saved.nextAction.trim() && props.view.destination?.id === id && (
        <WheelStep
          workspace={props.view.destination}
          step={saved.nextAction}
          session={session}
        />
      )}
      {personal && <Share {...props} />}
      <Button onClick={props.close}>{x.all}</Button>
    </>
  );
}
