import { WeeklyAnswers } from '../responsibilities/weekly';
import { WeeklyHandoffs } from '../calendar/handoff-table';
import { PageHeading } from '../page-help';
import { MissionSummary } from '../planning/mission';
import { WeeklyGuidePanel } from './guide';
import { taskSchema, taskUpdate } from '@kompass/contracts/everyday';
import { mm } from '../food/meal-messages';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { z } from 'zod';
import { Button, Field } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  weekDate,
  weekRange,
  normalizeWeek,
  weeklyContext,
  weeklyView,
  weeklyGuide,
  type WeeklyGuide,
  weeklyReviewList,
  weeklyPlanSchema,
  weeklyContributionSchema,
  weeklyReviewSchema,
  type WeeklyPlan,
  type WeeklyContribution,
} from '@kompass/contracts/weekly';
import { api } from '../account/api';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { Loading } from '../account/shared';
import { WorkspaceFrame, ReadError, styles } from '../planning/shared';
import { addDays } from '../calendar/dates';
import { PlanForm, ContributionForm, ReviewForm } from './forms';
import { PlanFacts, Directions, ScheduleFacts, SnapshotFacts } from './view';
import { wm } from './messages';
import css from './styles.module.css';
const path = (workspace: string, week: string) =>
  '/workspaces/' + workspace + '/week/' + week;
export function WeeklyPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => <WeeklyWorkspace key={id} id={id} session={session} />}
    </WorkspaceFrame>
  );
}
function WeeklyWorkspace({ id, session }: { id: string; session: Session }) {
  const { week } = useParams();
  const query = useQuery({
    queryKey: ['weekly-context', session.user!.id, id],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + id + '/weekly/context',
        weeklyContext,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  useEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  const fallback = query.error ? (
    <ReadError error={query.error} retry={() => void query.refetch()} />
  ) : undefined;
  if (!query.data) return fallback ?? <Loading />;
  if (week === undefined && query.isFetching) return <Loading />;
  const selected = weekDate.safeParse(week ?? query.data.currentWeek);
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={fallback}
    >
      {!selected.success ? (
        <>
          <p role="alert">{wm.invalidWeek}</p>
          <Link to={path(id, query.data.currentWeek)}>{wm.current}</Link>
        </>
      ) : week === undefined ? (
        <Navigate to={path(id, selected.data)} replace />
      ) : (
        <WeekPage
          key={selected.data}
          id={id}
          week={selected.data}
          currentWeek={query.data.currentWeek}
          session={session}
        />
      )}
    </Revalidation>
  );
}
function WeekNavigation({
  id,
  week,
  currentWeek,
}: {
  id: string;
  week: string;
  currentWeek: string;
}) {
  const navigate = useNavigate(),
    [selected, setSelected] = useState(week),
    [invalid, setInvalid] = useState(false);
  const previous = addDays(week, -7),
    next = addDays(week, 7);
  return (
    <nav aria-label={wm.navigation} className={css.stack}>
      <div className={styles.actions}>
        {weekDate.safeParse(previous).success && (
          <Link to={path(id, previous)}>{wm.previous}</Link>
        )}
        <Link to={path(id, currentWeek)}>{wm.current}</Link>
        {weekDate.safeParse(next).success && (
          <Link to={path(id, next)}>{wm.next}</Link>
        )}
      </div>
      <form
        className={styles.actions}
        onSubmit={(event) => {
          event.preventDefault();
          try {
            void navigate(path(id, normalizeWeek(selected)));
            setInvalid(false);
          } catch {
            setInvalid(true);
          }
        }}
      >
        <Field
          label={wm.choose}
          type="date"
          required
          min="1900-01-01"
          max="2200-12-28"
          value={selected}
          onChange={(event) => {
            setSelected(event.target.value);
            setInvalid(false);
          }}
        />
        <Button type="submit">{wm.show}</Button>
      </form>
      {invalid && <p role="alert">{wm.invalidWeek}</p>}
    </nav>
  );
}
type Editor = { key: number } & (
  | { kind: 'plan'; initial: WeeklyPlan | null }
  | { kind: 'contribution'; initial: WeeklyContribution | null }
  | { kind: 'review' }
);
function WeekPage({
  id,
  week,
  currentWeek,
  session,
}: {
  id: string;
  week: string;
  currentWeek: string;
  session: Session;
}) {
  const [moving, setMoving] = useState(false);
  const [active, setActive] = useState<WeeklyGuide>();
  const root = '/api/workspaces/' + id + '/weekly/' + week;
  const scope = useRef(new AbortController());
  useEffect(() => {
    scope.current = new AbortController();
    return () => scope.current.abort();
  }, []);
  const query = useQuery({
    refetchInterval: active ? 12000 : false,
    queryKey: ['weekly', session.user!.id, id, week],
    queryFn: ({ signal }) => api(root, weeklyView, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const history = useQuery({
    queryKey: ['weekly-reviews', session.user!.id, id, week],
    queryFn: ({ signal }) =>
      api(root + '/reviews', weeklyReviewList, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  useEffect(() => {
    if (accessDenied(query.error) || accessDenied(history.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error, history.error]);
  const [editor, setEditor] = useState<Editor>(),
    [notice, setNotice] = useState('');
  const counter = useRef(0),
    restore = useRef<Editor['kind'] | undefined>(undefined);
  const planButton = useRef<HTMLButtonElement>(null),
    contributionButton = useRef<HTMLButtonElement>(null),
    reviewButton = useRef<HTMLButtonElement>(null);
  const open = (
    value:
      | Omit<Extract<Editor, { kind: 'plan' }>, 'key'>
      | Omit<Extract<Editor, { kind: 'contribution' }>, 'key'>
      | { kind: 'review' },
  ) => {
    restore.current = undefined;
    setNotice('');
    setEditor({ ...value, key: ++counter.current });
  };
  const close = () => {
    restore.current = editor?.kind;
    setEditor(undefined);
  };
  // The replacement action exists only after React commits the closed editor.
  useLayoutEffect(() => {
    const kind = restore.current;
    if (
      !kind ||
      editor ||
      query.isFetching ||
      history.isFetching ||
      query.error ||
      history.error
    )
      return;
    const target =
      kind === 'review'
        ? reviewButton
        : kind === 'contribution'
          ? contributionButton
          : planButton;
    restore.current = undefined;
    target.current?.focus();
  }, [
    editor,
    query.isFetching,
    history.isFetching,
    query.error,
    history.error,
  ]);
  const refresh = async () => {
    const [fresh, records] = await Promise.all([
      query.refetch(),
      history.refetch(),
    ]);
    const error = fresh.error ?? records.error;
    if (error) {
      if (!scope.current.signal.aborted && accessDenied(error))
        window.dispatchEvent(new Event(accessChanged));
      throw error;
    }
    return fresh.data!;
  };
  async function mutate<T>(target: string, schema: z.ZodType<T>, body: object) {
    const signal = scope.current.signal;
    try {
      return await api(
        target,
        schema,
        { method: 'POST', csrf: session.csrfToken, body },
        signal,
      );
    } finally {
      if (!signal.aborted) await refresh();
    }
  }
  const reload = async (signal: AbortSignal) => {
    const fresh = await refresh();
    if (signal.aborted || !editor) return;
    const key = ++counter.current;
    setEditor((current) =>
      current?.key !== editor.key
        ? current
        : current.kind === 'plan'
          ? { kind: 'plan', initial: fresh.plan, key }
          : current.kind === 'contribution'
            ? {
                kind: 'contribution',
                initial:
                  fresh.contributions.find(
                    (entry) => entry.authorId === session.user!.id,
                  ) ?? null,
                key,
              }
            : current,
    );
  };
  const error = query.error ?? history.error;
  const fallback = error ? (
    <ReadError error={error} retry={() => void refresh().catch(() => {})} />
  ) : undefined;
  if (!query.data || !history.data) return fallback ?? <Loading />;
  const data = query.data,
    contribution =
      data.contributions.find((entry) => entry.authorId === session.user!.id) ??
      null;
  const caption = wm.week(week, weekRange(week).lastDate);
  const saved = (message: string) => {
    close();
    setNotice(message);
  };
  const planAction = (
    <Button
      disabled={moving}
      ref={planButton}
      onClick={() => open({ kind: 'plan', initial: data.plan })}
    >
      {data.plan ? wm.edit : wm.create}
    </Button>
  );
  const contributionAction = (
    <Button
      disabled={moving}
      ref={contributionButton}
      onClick={() => open({ kind: 'contribution', initial: contribution })}
    >
      {contribution ? wm.editContribution : wm.writeContribution}
    </Button>
  );
  const editorForm = editor && (
    <>
      {editor?.kind === 'plan' && (
        <PlanForm
          key={editor.key}
          initial={editor.initial}
          data={data}
          cancel={close}
          submit={(input) => mutate(root, weeklyPlanSchema, input)}
          saved={() => saved(wm.saved)}
          reload={reload}
        />
      )}
      {editor?.kind === 'contribution' && (
        <ContributionForm
          key={editor.key}
          initial={editor.initial}
          cancel={close}
          submit={(input) =>
            mutate(root + '/contribution', weeklyContributionSchema, input)
          }
          saved={() => saved(wm.contributionSaved)}
          reload={reload}
        />
      )}
    </>
  );
  const reflections = (
    <>
      {data.plan && (
        <section className={styles.card}>
          <h2>{wm.contributionTitle}</h2>
          <p>{wm.contributionHint}</p>
          {!data.contributions.length && <p>{wm.noContributions}</p>}
          {data.contributions.map((entry) => (
            <div key={entry.id} className={styles.row}>
              <h3>{entry.authorName}</h3>
              <p className={css.notes}>{entry.body}</p>
            </div>
          ))}
        </section>
      )}
    </>
  );
  const personal = session.user!.personalWorkspaceId;
  return (
    <>
      <header>
        <PageHeading
          firstStep={
            !active &&
            !editor &&
            !moving &&
            !error &&
            !query.isFetching &&
            !history.isFetching
              ? planButton
              : undefined
          }
        >
          {wm.title}
        </PageHeading>
        <MissionSummary
          actor={session.user!.id}
          workspace={id}
          personal={id === session.user!.personalWorkspaceId}
        />
        <p className={styles.lead}>{wm.intro}</p>
        <p>{caption}</p>
      </header>
      {!active && (
        <>
          <Link to={'/workspaces/' + id + '/food/week/' + week}>
            {mm.title}
          </Link>
          <WeekNavigation id={id} week={week} currentWeek={currentWeek} />
        </>
      )}
      <Revalidation
        pending={(!active && query.isFetching) || history.isFetching}
        error={error}
        fallback={fallback}
      >
        {id.toLowerCase() !== personal && (!editor || active) && (
          <WeeklyGuidePanel
            session={session}
            actor={session.user!.id}
            data={data}
            workspace={id}
            personal={personal}
            active={active}
            show={(value) => {
              setNotice('');
              setActive(value);
            }}
            save={(input) =>
              input.notes
                ? api(
                    root + '/guide',
                    weeklyGuide,
                    { method: 'POST', csrf: session.csrfToken, body: input },
                    scope.current.signal,
                  )
                : mutate(root + '/guide', weeklyGuide, input)
            }
            refresh={refresh}
            assign={async (task, assigneeId) => {
              await mutate(
                '/api/workspaces/' + id + '/tasks/' + task.id + '/edit',
                taskSchema,
                taskUpdate.parse({
                  ...task,
                  assigneeId,
                  expectedVersion: task.version,
                }),
              );
            }}
            pending={moving}
            wait={setMoving}
            planAction={planAction}
            contributionAction={contributionAction}
            editor={editorForm}
            reflections={reflections}
            notice={notice}
          />
        )}
        {!active && (
          <>
            <p>{wm.emptyHint}</p>
            {notice && <p role="status">{notice}</p>}
            {!editor && (
              <div className={styles.actions}>
                {planAction}
                {data.plan && contributionAction}
                {data.plan && week <= data.schedule.asOf && (
                  <Button
                    disabled={moving}
                    ref={reviewButton}
                    onClick={() => open({ kind: 'review' })}
                  >
                    {wm.review}
                  </Button>
                )}
              </div>
            )}
            {editorForm}
            {editor?.kind === 'review' && (
              <ReviewForm
                key={editor.key}
                workspace={id}
                week={week}
                caption={caption}
                session={session}
                cancel={close}
                submit={(input) =>
                  mutate(root + '/reviews', weeklyReviewSchema, input)
                }
                saved={() => saved(wm.reviewSaved)}
              />
            )}
            {id.toLowerCase() !== personal && (
              <>
                <WeeklyAnswers
                  actor={session.user!.id}
                  workspace={id}
                  week={week}
                  members={data.schedule.assignees}
                />
                <WeeklyHandoffs
                  week={week}
                  workspace={id}
                  slots={data.handoffs ?? []}
                  members={data.schedule.assignees}
                />
              </>
            )}
            <div className={css.layout}>
              <section className={styles.card}>
                <h2>{wm.planTitle}</h2>
                {data.plan ? <PlanFacts plan={data.plan} /> : <p>{wm.empty}</p>}
              </section>
              <div className={css.stack}>
                <div className={styles.card}>
                  <Directions
                    plans={data.directionPlans}
                    week={week}
                    workspace={id}
                  />
                </div>
                <div className={styles.card}>
                  <ScheduleFacts
                    schedule={data.schedule}
                    overlaps={data.overlaps}
                    workspace={id}
                  />
                </div>
              </div>
            </div>
            {reflections}
            <section className={styles.card}>
              <h2>{wm.history}</h2>
              {week > data.schedule.asOf && <p>{wm.futureReview}</p>}
              {!history.data.reviews.length && <p>{wm.noReviews}</p>}
              {history.data.reviews.map((review) => (
                <article
                  key={review.id}
                  aria-label={wm.revision(review.revision)}
                  className={styles.row}
                >
                  <h3>{wm.revision(review.revision)}</h3>
                  <p className={styles.meta}>
                    {wm.recorded(review.authorName, review.recordedAt)}
                  </p>
                  <p className={css.notes}>{review.snapshot.conclusion}</p>
                  <details className={css.details}>
                    <summary>{wm.showSnapshot}</summary>
                    <SnapshotFacts snapshot={review.snapshot} />
                  </details>
                </article>
              ))}
            </section>
          </>
        )}
      </Revalidation>
    </>
  );
}
