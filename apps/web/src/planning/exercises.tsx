import { RelationshipHome, ReflectionCards } from './reflection-editor';
import { Perspectives } from './perspectives';
import { r } from './reflection-messages';
import { PageHeading } from '../page-help';
import { c } from './conversation-messages';
import { useState, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@kompass/design-system';
import {
  classicKind,
  isReflection,
  exerciseList,
  exerciseSession,
  type ExerciseKind,
  type ExerciseSession,
} from '@kompass/contracts/exercises';
import type { Session } from '@kompass/contracts/accounts';
import type { WorkspaceView } from '../workspace-navigation';
import { api } from '../account/api';
import { Revalidation } from '../account/revalidation';
import { Loading } from '../account/shared';
import { Icon } from '../ui/icon';
import { styles, SaveForm, ReadError } from './shared';
import { ExerciseEditor } from './exercise-editor';
import { ExerciseResult } from './exercise-result';
import { x } from './exercise-messages';
import css from './exercise.module.css';

const icons = {
  mission: 'compass',
  value: 'goal',
  role: 'people',
  time: 'calendar',
  energy: 'repeat',
  ideal: 'home',
  future: 'project',
} as const;
export function Exercises({
  session,
  id,
  view,
  relationship,
}: {
  relationship: boolean;
  session: Session;
  id: string;
  view: WorkspaceView;
}) {
  const personal = id === session.user!.personalWorkspaceId;
  const [edit, setEdit] = useState<{
    kind: ExerciseKind;
    draft: ExerciseSession | undefined;
  }>();
  const [selected, setSelected] = useState<string>();
  const [paused, setPaused] = useState(false);
  const url = '/api/workspaces/' + id + '/exercises';
  const query = useQuery({
    queryKey: ['exercises', session.user!.id, id],
    queryFn: ({ signal }) => api(url, exerciseList, undefined, signal),
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: personal || selected ? false : 15000,
  });
  const refresh = async () => {
    await query.refetch();
  };
  const timeAction = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const loaded = !!query.data;
  const [params] = useSearchParams();
  const started = useRef(false);
  useEffect(() => {
    if (
      relationship ||
      started.current ||
      !query.data ||
      params.get('start') !== 'parenting'
    )
      return;
    started.current = true;
    setEdit({
      kind: 'parenting',
      draft: query.data.sessions.find(
        (s) => !s.completedAt && s.kind === 'parenting',
      ),
    });
  }, [params, query.data, relationship]);
  useEffect(() => {
    if (!loaded || edit) return;
    const node = title.current;
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: 'start' });
  }, [loaded, selected, edit]);
  if (!query.data)
    return query.error ? (
      <ReadError error={query.error} retry={() => void refresh()} />
    ) : (
      <Loading />
    );
  const { sessions, copies } = query.data;
  const sharedValues = copies.filter((c) => c.kind === 'value');
  const completed = sessions.filter(
    (s) => s.completedAt && (s.kind === 'relationship') === relationship,
  );
  const start = (kind: ExerciseKind) =>
    setEdit({
      kind,
      draft: sessions.find((s) => !s.completedAt && s.kind === kind),
    });
  const result = completed.find((s) => s.id === selected);
  function close() {
    setEdit(undefined);
    setSelected(undefined);
    setPaused(false);
  }
  const audience =
    view.destination?.id === id && !personal
      ? x.wholeGroup + ' · ' + view.destination.name
      : x.wholeGroup;
  const conversationDraft = sessions.find(
    (s) => s.kind === 'mission' && !s.completedAt,
  );
  const recent = completed.find(
    (s) => s.kind === 'mission' && s.entries[0]?.aspiration,
  );
  const intro = personal ? x.intro : x.groupIntro;
  return (
    <Revalidation
      pending={query.isFetching}
      reserveSpace
      error={query.error}
      fallback={
        query.error ? (
          <ReadError error={query.error} retry={() => void refresh()} />
        ) : (
          <></>
        )
      }
    >
      <div className={css.page}>
        <Link
          to={
            '/workspaces/' +
            id +
            (relationship ? '/compass?exercises=1' : '/compass')
          }
        >
          {relationship ? x.all : x.back}
        </Link>
        <PageHeading
          firstStep={!relationship && !edit && !result ? timeAction : undefined}
          ref={title}
          className={css.title}
          id="exercise-heading"
          tabIndex={-1}
        >
          {edit
            ? !personal && edit.kind === 'mission'
              ? c.title
              : x.names[edit.kind]
            : relationship
              ? r.title
              : x.heading}
        </PageHeading>
        <p className={css.privacy}>
          <Icon name={personal ? 'lock' : 'people'} />
          {personal ? (
            x.private
          ) : (
            <span>
              <strong>{audience}</strong>
              <br />
              {x.group}
            </span>
          )}
        </p>
        {edit ? (
          <>
            {!personal && edit.kind === 'value' && sharedValues.length > 0 && (
              <section className={css.panel} aria-label={x.sharedValues}>
                <h2>{x.sharedValues}</h2>
                <p>{x.discussion}</p>
                {sharedValues.map((c) => (
                  <p key={c.id}>
                    <strong>{c.authorName}</strong> · {c.results.join(' · ')}
                  </p>
                ))}
                <Button onClick={() => void refresh()}>{x.refresh}</Button>
              </section>
            )}
            <ExerciseEditor
              {...edit}
              previous={completed.find((s) => s.kind === edit.kind)}
              groupName={
                view.destination?.id === id ? view.destination.name : null
              }
              timeAreas={query.data.timeAreas}
              personal={personal}
              audience={audience}
              close={close}
              reload={async () => {
                const fresh = await query.refetch();
                if (fresh.isSuccess) close();
              }}
              save={async (input) => {
                const saved = await api(url, exerciseSession, {
                  method: 'POST',
                  csrf: session.csrfToken,
                  body: input,
                });
                await refresh();
                setEdit(undefined);
                setPaused(!saved.completedAt);
                setSelected(saved.completedAt ? saved.id : undefined);
              }}
            />
          </>
        ) : result ? (
          <ExerciseResult
            session={session}
            view={view}
            id={id}
            saved={result}
            refresh={refresh}
            close={close}
          />
        ) : (
          <>
            {paused && <p role="status">{x.saved}</p>}
            {relationship ? (
              <RelationshipHome
                session={session}
                view={view}
                personal={personal}
                sessions={sessions}
                start={start}
              />
            ) : (
              <>
                {!personal && (
                  <section className={css.conversation}>
                    <h2 className={css.summary}>{c.title}</h2>
                    <p>{c.intro}</p>
                    <Button
                      className={css.primary}
                      onClick={() =>
                        setEdit({ kind: 'mission', draft: conversationDraft })
                      }
                    >
                      {conversationDraft ? c.resume : c.start}
                    </Button>
                    {recent && (
                      <Button onClick={() => setSelected(recent.id)}>
                        {c.summary} · {recent.entries[0]!.aspiration}
                      </Button>
                    )}
                    <a
                      href="/kompassamtal.html"
                      download="samtid-samtalsblad.html"
                    >
                      {c.travel}
                    </a>
                  </section>
                )}
                <p className={styles.lead}>{x.stepsHint}</p>
                <div className={css.jumps}>
                  <a href="#everyday">{x.startArea}</a>
                  <a href="#foundation">
                    {personal ? x.foundation : x.groupFoundation}
                  </a>
                  <a href="#reflections">{r.catalog}</a>
                  <a href="#exercise-history">{x.jumpHistory}</a>
                  {copies.length > 0 && (
                    <a href="#exercise-copies">{x.jumpShared}</a>
                  )}
                </div>
                {(['everyday', 'foundation'] as const).map((section) => (
                  <section key={section} id={section} className={css.section}>
                    <h2>
                      {section === 'everyday'
                        ? x.startArea
                        : personal
                          ? x.foundation
                          : x.groupFoundation}
                    </h2>
                    <div className={css.cards}>
                      {classicKind.options
                        .filter(
                          (kind) =>
                            (personal || kind !== 'mission') &&
                            (section === 'foundation') ===
                              ['value', 'mission', 'role'].includes(kind),
                        )
                        .map((kind) => {
                          const draft = sessions.find(
                            (s) => s.kind === kind && !s.completedAt,
                          );
                          const name = x.names[kind];
                          return (
                            <section key={kind} className={css.tile}>
                              <Icon name={icons[kind]} />
                              <h3>{name}</h3>
                              <p>{intro[kind]}</p>
                              {draft && (
                                <div className={css.meter}>
                                  <span>{x.step(draft.step)}</span>
                                  <progress
                                    max={3}
                                    value={draft.step}
                                    aria-label={x.step(draft.step)}
                                  />
                                </div>
                              )}
                              <Button
                                ref={kind === 'time' ? timeAction : undefined}
                                className={draft ? css.primary : undefined}
                                onClick={() => setEdit({ kind, draft })}
                              >
                                {(draft ? x.resume : x.start) +
                                  name.toLocaleLowerCase('sv-SE')}
                                <Icon name="arrow" />
                              </Button>
                            </section>
                          );
                        })}
                    </div>
                  </section>
                ))}
                <ReflectionCards id={id} start={start} sessions={sessions} />
              </>
            )}
            <Perspectives
              id={id}
              session={session}
              relationship={relationship}
            />
            <section id="exercise-history" className={css.panel}>
              <h2>{relationship ? r.history : x.history}</h2>
              {!completed.length && <p className={styles.meta}>{x.empty}</p>}
              {completed.map((s, i) => (
                <div key={s.id} className={css.history}>
                  <div>
                    <strong>
                      {isReflection(s.kind)
                        ? s.nextAction || x.names[s.kind]
                        : s.entries.map((e) => e.title).join(' · ')}
                    </strong>
                    <p className={styles.meta}>
                      {new Date(s.completedAt!).toLocaleString('sv-SE')}
                    </p>
                  </div>
                  <Button onClick={() => setSelected(s.id)}>
                    {(!personal && s.kind === 'mission'
                      ? c.show
                      : x.show + x.names[s.kind].toLocaleLowerCase('sv-SE')) +
                      ' · ' +
                      (completed.length - i)}
                  </Button>
                </div>
              ))}
            </section>
            {!relationship && copies.length > 0 && (
              <section id="exercise-copies" className={css.panel}>
                <h2>{personal ? x.mine : x.copies}</h2>
                {!personal && copies.some((c) => c.kind === 'value') && (
                  <p className={css.summary}>{x.discussion}</p>
                )}
                {copies.map((copy) => (
                  <div key={copy.id} className={styles.row}>
                    <h3>
                      {x.names[copy.kind]} ·{' '}
                      {personal ? copy.destinationName : copy.authorName}
                    </h3>
                    <p className={styles.meta}>
                      {new Date(copy.publishedAt).toLocaleString('sv-SE')}
                    </p>
                    {copy.results.map((r, i) => (
                      <p key={i} className={styles.text}>
                        {r}
                      </p>
                    ))}
                    {personal && (
                      <SaveForm
                        label={x.revoke}
                        action={async () => {
                          await api(
                            '/api/published-exercises/' + copy.id + '/revoke',
                            z.object({ ok: z.boolean() }),
                            {
                              method: 'POST',
                              csrf: session.csrfToken,
                              body: {},
                            },
                          );
                          await refresh();
                        }}
                      />
                    )}
                  </div>
                ))}
              </section>
            )}
            {!relationship && !personal && (
              <Button onClick={() => void refresh()}>{x.refresh}</Button>
            )}
          </>
        )}
      </div>
    </Revalidation>
  );
}
