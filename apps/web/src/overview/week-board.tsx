import { QuickCreate, type QuickAction } from './quick-create';
import type { FoodShortcuts } from '../food/dashboard';
import { gm } from '../weekly/guide-messages';
import { Latest } from '../check-ins/latest';
import { PageHeading } from '../page-help';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import type { WorkspaceSummary } from '@kompass/contracts/overview';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { Loading } from '../account/shared';
import { Icon } from '../ui/icon';
import { dateLabel } from '../calendar/dates';
import { weekNumber } from '../calendar/week';
import { MissionSummary } from '../planning/mission';
import { Agenda } from './agenda';
import { x } from '../planning/exercise-messages';
import { selectorLabel } from '../workspace-navigation';
import scene from '../assets/warm-journal.jpg';
import { TaskChecklist } from './task-checklist';
import { readBoard, updateWeek, type Board } from './board-data';
import { b } from './board-messages';
import { m } from './messages';
import css from './week-board.module.css';

function Priorities({
  week,
  target,
}: {
  week: Board;
  target: WorkspaceSummary;
}) {
  const sources = week.sources.filter((source) => source.priorities.length);
  return (
    <section
      className={css.panel + ' ' + css.fullWidth}
      aria-label={b.priorities}
    >
      <h2>{b.priorities}</h2>
      <div className={css.overviewColumns}>
        {(week.focus || week.recovery) && (
          <div>
            {week.sources.length > 1 && (
              <span className={css.label}>{b.focusIn(m.personal)}</span>
            )}
            {week.focus && <p className={css.focus}>{week.focus}</p>}
            {week.recovery && (
              <p className={css.recovery}>
                {b.recovery} · {week.recovery}
              </p>
            )}
          </div>
        )}
        {sources.map((source) => (
          <div key={source.id}>
            <Link
              className={css.source}
              aria-label={b.openWeek(source.label)}
              to={'/workspaces/' + source.id + '/week/' + week.currentWeek}
            >
              {source.label}
              <Icon name="arrow" />
            </Link>
            <ul className={css.priorities}>
              {source.priorities.map((title, i) => (
                <li key={i}>{title}</li>
              ))}
            </ul>
          </div>
        ))}
        {!week.focus && !week.recovery && !sources.length && (
          <p className={css.focus}>
            {target.kind === 'group' ? b.blankSharedWeek : b.blankWeek}
          </p>
        )}
      </div>
    </section>
  );
}

function Stats({ week, showWeek }: { week: Board; showWeek: () => void }) {
  const planned = week.tasks.filter(
    (t) => !t.archived && t.status !== 'paused',
  );
  const done = planned.filter((t) => t.status === 'completed').length;
  const count = week.sources.reduce((n, g) => n + g.count, 0);
  return (
    <section className={css.panel + ' ' + css.stats} aria-label={b.stats}>
      <div className={css.row}>
        <h2>{b.stats}</h2>
        <span className={css.badge}>
          {b.week(weekNumber(week.currentWeek))}
        </span>
      </div>
      <div className={css.figures}>
        <div>
          <span>{b.completed}</span>
          <strong>{b.progress(done, planned.length)}</strong>
          {planned.length > 0 && (
            <progress
              aria-label={b.completed}
              max={planned.length}
              value={done}
            />
          )}
        </div>
        <div>
          <span>{b.goals}</span>
          <strong>{count}</strong>
          {week.sources.length === 1 ? (
            <Link to={'/workspaces/' + week.sources[0]!.id + '/goals'}>
              {b.seeGoals}
            </Link>
          ) : (
            <details>
              <summary>{b.seeGoals}</summary>
              {week.sources.map((g) => (
                <Link key={g.id} to={'/workspaces/' + g.id + '/goals'}>
                  {g.label} · {g.count}
                </Link>
              ))}
            </details>
          )}
        </div>
      </div>
      <button className={css.activities} type="button" onClick={showWeek}>
        {b.planned}
        <strong>{week.events.length}</strong>
        <span className={css.sr}>{b.showWeek}</span>
        <Icon name="arrow" />
      </button>
    </section>
  );
}

export function WeekBoard({
  workspaces,
  target,
  session,
  heading,
  together,
  food,
}: {
  food: FoodShortcuts;
  workspaces: WorkspaceSummary[];
  target: WorkspaceSummary;
  session: Session;
  heading: string;
  together: Extract<WorkspaceSummary, { kind: 'group' }> | undefined;
}) {
  const client = useQueryClient();
  const queryKey = [
    'overview-week',
    session.user!.id,
    target.id,
    workspaces.map((w) => w.id),
  ];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => readBoard(target.id, workspaces, signal),
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: 300000,
  });
  useEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  const week = query.isFetching || query.error ? undefined : query.data;
  const input = useRef<HTMLInputElement>(null);
  const agenda = useRef<{ showWeek: () => void }>(null);
  const [creating, setCreating] = useState(false);
  const [quick, setQuick] = useState<{ action: QuickAction; week: string }>();
  const [notice, announce] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const close = () => {
    returnFocus.current = true;
    setQuick(undefined);
  };
  useLayoutEffect(() => {
    if (!quick && returnFocus.current) {
      returnFocus.current = false;
      trigger.current?.focus();
    }
  }, [quick]);
  const root = '/workspaces/' + target.id;
  const shared = target.kind === 'group';
  const groups = workspaces.filter((w) => w.kind === 'group');
  const prompt = shared
    ? b.sharedQuestion
    : groups.length
      ? b.combinedQuestion
      : b.privateQuestion;
  const hint = shared
    ? b.sharedHint
    : together
      ? b.combinedHint(selectorLabel(together, workspaces))
      : groups.length
        ? b.severalHint
        : b.personalHint;
  const name = session.user!.displayName.trim().split(/\s+/)[0]!;
  return (
    <>
      <div className={css.intro}>
        <div>
          <PageHeading>{heading}</PageHeading>
          <p>{b.hello(name)}</p>
        </div>
        <div className={css.controls}>
          {week && (
            <time dateTime={week.asOf}>
              {dateLabel(week.asOf)} {week.asOf.slice(0, 4)}
            </time>
          )}
          <div
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget))
                setCreating(false);
            }}
            className={css.create}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setCreating(false);
                trigger.current?.focus();
              }
            }}
          >
            <button
              ref={trigger}
              type="button"
              disabled={!!quick}
              aria-expanded={creating}
              onClick={() => setCreating(!creating)}
            >
              {b.create}
            </button>
            {creating && (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    if (input.current) input.current.focus();
                    else trigger.current?.focus();
                  }}
                  disabled={!week}
                >
                  {b.focusTask}
                </button>
                <Link
                  to={
                    '/workspaces/' +
                    session.user!.personalWorkspaceId +
                    '/check-ins?new=1'
                  }
                >
                  {b.checkIn}
                </Link>
                {(['priority', 'event', 'dinner', 'grocery'] as const).map(
                  (action) => (
                    <button
                      type="button"
                      key={action}
                      disabled={!week}
                      onClick={() => {
                        if (!week) return;
                        setCreating(false);
                        announce('');
                        setQuick({ action, week: week.currentWeek });
                      }}
                    >
                      {b[action]}
                    </button>
                  ),
                )}
                <Link to={root + '/wheel?new=1'}>
                  {b.reflection} · {selectorLabel(target, workspaces)}
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
      {quick && (
        <QuickCreate
          {...quick}
          workspaces={workspaces}
          session={session}
          close={close}
          saved={(text) => {
            close();
            announce(text);
            void query.refetch();
          }}
          food={(id, action) => {
            setQuick(undefined);
            food(id, action);
          }}
        />
      )}
      {notice && <p role="status">{notice}</p>}
      <div className={css.board}>
        <section aria-label={b.direction} className={css.hero}>
          <img
            data-scene="overview"
            src={scene}
            alt=""
            width="1536"
            height="1024"
          />
          <h2>{prompt}</h2>
          <p>{hint}</p>
          {shared && week?.step && <p>{b.step(gm.labels[week.step])}</p>}
          <div className={css.actions}>
            <Link to={root + '/compass?exercises=1'}>
              {x.heading}
              <Icon name="arrow" />
            </Link>
            {together && (
              <Link
                aria-label={m.together(together.name)}
                to={'/workspaces/' + together.id + '/compass?exercises=1'}
              >
                {m.togetherLabel}
                <Icon name="people" />
              </Link>
            )}
            <Link to={root + '/week'}>
              {shared ? b.weeklyConversation : m.planWeek}
              <Icon name="calendar" />
            </Link>
          </div>
          {groups.length > 1 && (
            <details className={css.groupChoices}>
              <summary>{b.chooseGroup}</summary>
              <p>{b.groupAudience}</p>
              {groups.map((group) => (
                <Link key={group.id} to={'/workspaces/' + group.id + '/week'}>
                  {selectorLabel(group, workspaces)} <Icon name="arrow" />
                </Link>
              ))}
            </details>
          )}
        </section>
        <Latest
          actor={session.user!.id}
          personal={session.user!.personalWorkspaceId}
          {...(workspaces.length === 1 ? { workspace: target.id } : {})}
        />
        <div className={css.missions + ' ' + css.overviewColumns}>
          {workspaces.map((w) => (
            <div className={css.mission} key={w.id}>
              {workspaces.length > 1 && (
                <span className={css.label}>
                  {selectorLabel(w, workspaces)}
                </span>
              )}
              <MissionSummary
                actor={session.user!.id}
                workspace={w.id}
                personal={w.kind === 'personal'}
                dashboard
              />
            </div>
          ))}
        </div>
        {week ? (
          <Priorities week={week} target={target} />
        ) : (
          <div className={css.panel + ' ' + css.fullWidth}>
            {query.error ? (
              <div role="alert">
                {b.failed}{' '}
                <button type="button" onClick={() => void query.refetch()}>
                  {b.retry}
                </button>
              </div>
            ) : (
              <Loading />
            )}
          </div>
        )}
        {query.data && (
          <Revalidation
            pending={query.isFetching}
            error={query.error}
            fallback={<></>}
          >
            <Agenda
              key={query.data.asOf}
              week={query.data}
              primary={target.id}
              ref={agenda}
            />
          </Revalidation>
        )}
        <TaskChecklist
          initial={target}
          session={session}
          workspaces={workspaces}
          input={input}
          week={query.data}
          pending={query.isFetching}
          error={query.error}
          refreshWeek={() => query.refetch()}
          onSaved={(task) => {
            client.setQueriesData<Board>(
              { queryKey, exact: true },
              (old) => old && updateWeek(old, task),
            );
            if (client.isFetching({ queryKey }))
              void client.invalidateQueries({ queryKey });
          }}
        />
        {week && (
          <Stats week={week} showWeek={() => agenda.current?.showWeek()} />
        )}
      </div>
    </>
  );
}
