import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import { calendarContext } from '@kompass/contracts/calendar';
import { familyView } from '@kompass/contracts/family';
import { compassItem } from '@kompass/contracts/planning';
import { Button, Field } from '@kompass/design-system';
import { selectorLabel, type WorkspaceView } from '../workspace-navigation';
import { PageHeading } from '../page-help';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation } from '../account/revalidation';
import {
  WorkspaceFrame,
  SaveForm,
  ReadError,
  styles,
} from '../planning/shared';
import { family as m } from './messages';
import { Activities } from './activities';
import css from '../planning/exercise.module.css';
import layout from './family.module.css';

export function FamilyPage({
  session,
  view,
}: {
  session: Session;
  view: WorkspaceView;
}) {
  return (
    <WorkspaceFrame session={session}>
      {(id) =>
        id === session.user!.personalWorkspaceId ? (
          <Choose view={view} id={id} />
        ) : (
          <Household
            key={session.user!.id + id}
            id={id}
            session={session}
            view={view}
          />
        )
      }
    </WorkspaceFrame>
  );
}
const exercise = (id: string) =>
  '/workspaces/' + id + '/compass?exercises=1&start=parenting';

function Choose({ id, view }: { id: string; view: WorkspaceView }) {
  const choices = view.available.filter((g) => g.kind === 'group');
  if (view.error)
    return (
      <ReadError error={view.error} retry={() => void view.choices.refetch()} />
    );
  if (view.choicesLoading) return <Loading />;
  return (
    <div className={css.page}>
      <PageHeading>{m.title}</PageHeading>
      <section className={css.conversation}>
        <h2>{m.choose}</h2>
        <p>{m.solo}</p>
        <div className={css.header}>
          {choices.map((g) => (
            <Link key={g.id} to={'/workspaces/' + g.id + '/family'}>
              {selectorLabel(g, view.available)}
            </Link>
          ))}
          {!choices.length && <Link to="/groups">{m.group}</Link>}
        </div>
        <Link to={exercise(id)}>{m.private}</Link>
      </section>
    </div>
  );
}

function Household({
  id,
  session,
  view,
}: {
  id: string;
  session: Session;
  view: WorkspaceView;
}) {
  const root = '/api/workspaces/' + id,
    actor = session.user!.id;
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['family', actor, id],
    queryFn: async ({ signal }) => {
      const [data, context] = await Promise.all([
        api(root + '/family', familyView, undefined, signal),
        api(root + '/calendar/context', calendarContext, undefined, signal),
      ]);
      return { ...data, today: context.asOf };
    },
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: 15000,
  });
  const [writing, setWriting] = useState(false);
  const start = useRef<HTMLButtonElement>(null);
  async function refresh() {
    await Promise.all(
      ['calendar', 'compass', 'annual', 'weekly', 'overview'].map((k) =>
        client.invalidateQueries({
          queryKey: k === 'overview' ? [k, actor] : [k, actor, id],
        }),
      ),
    );
    await query.refetch();
  }
  const data = query.data;
  if (!data && !query.error) return <Loading />;
  const error = (
    <ReadError error={query.error} retry={() => void query.refetch()} />
  );
  if (!data) return error;
  const group = view.selected.data?.workspaces.find((w) => w.id === id);
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      reserveSpace
      fallback={query.error ? error : undefined}
    >
      <div className={css.page}>
        <div className={css.header}>
          <PageHeading firstStep={start}>{m.title}</PageHeading>
          <Button className={css.quiet} onClick={() => void query.refetch()}>
            {m.refresh}
          </Button>
        </div>
        <p className={layout.note}>
          <strong>{group?.name}</strong> · {m.audience}
        </p>
        <div className={layout.columns}>
          <section className={css.conversation}>
            <h2>{m.direction}</h2>
            {data.visions.length ? (
              data.visions.map((v, i) => (
                <p key={i} className={layout.vision}>
                  {v}
                </p>
              ))
            ) : (
              <p>{m.prompt}</p>
            )}
            {data.values.length > 0 && (
              <p>
                <strong>{m.values}</strong> · {data.values.join(' · ')}
              </p>
            )}
            {writing ? (
              <SaveForm
                label={m.saveVision}
                secondary={
                  <Button onClick={() => setWriting(false)}>{m.cancel}</Button>
                }
                action={async (d) => {
                  await api(root + '/compass', compassItem, {
                    method: 'POST',
                    csrf: session.csrfToken,
                    body: { title: d.get('title'), kind: 'vision' },
                  });
                  setWriting(false);
                  await refresh();
                }}
              >
                <Field
                  label={m.direction}
                  name="title"
                  autoFocus
                  required
                  maxLength={80}
                  pattern=".*\S.*"
                />
              </SaveForm>
            ) : (
              <div className={styles.actions}>
                <Button ref={start} onClick={() => setWriting(true)}>
                  {data.visions.length ? m.more : m.vision}
                </Button>
                {data.visions.length > 0 && (
                  <Link to={'/workspaces/' + id + '/compass'}>{m.compass}</Link>
                )}
              </div>
            )}
          </section>
          <section className={css.panel}>
            <h2>{m.parenting}</h2>
            <p>{data.parenting || m.question}</p>
            {data.parenting && <p className={layout.note}>{m.source}</p>}
            <Link to={exercise(id)}>{m.reflect}</Link>
          </section>
        </div>
        <Activities id={id} session={session} data={data} refresh={refresh} />
      </div>
    </Revalidation>
  );
}
