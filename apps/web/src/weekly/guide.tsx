import { WeeklyAnswers } from '../responsibilities/weekly';
import { m as responsibility } from '../responsibilities/copy';
import { WeeklyHandoffs } from '../calendar/handoff-table';
import { useQuery } from '@tanstack/react-query';
import { projectsRead } from '@kompass/contracts/everyday';
import { api } from '../account/api';
import { ReadError } from '../planning/shared';
import { DraftGuard } from './draft-guard';
import type { Session } from '@kompass/contracts/accounts';
import { Menu } from '../food/meal-week';
import { Shopping } from '../food/shopping';
import { addDays, firstDate } from '../calendar/dates';
import { useGuideDraft } from './guide-draft';
import { Preview, Agreements } from './agreement';
import { Latest } from '../check-ins/latest';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@kompass/design-system';
import {
  guideStep,
  type WeeklyGuide,
  type WeeklyGuideCommand,
  type WeeklyView,
} from '@kompass/contracts/weekly';
import { ApiError } from '../account/api';
import { styles } from '../planning/shared';
import { mm } from '../food/meal-messages';
import { sm } from '../food/shopping-messages';
import { Directions, PlanFacts, ScheduleFacts } from './view';
import { Responsibility, type Assign } from './responsibility';
import { gm } from './guide-messages';
import { wm } from './messages';
import css from './guide.module.css';

type Props = {
  session: Session;
  actor: string;
  data: WeeklyView;
  workspace: string;
  personal: string;
  active: WeeklyGuide | undefined;
  show: (guide: WeeklyGuide | undefined) => void;
  save: (input: WeeklyGuideCommand) => Promise<WeeklyGuide>;
  refresh: () => Promise<WeeklyView>;
  assign: Assign;
  planAction: ReactNode;
  contributionAction: ReactNode;
  pending: boolean;
  wait: (value: boolean) => void;
  editor: ReactNode;
  reflections: ReactNode;
  notice: string;
};

export function WeeklyGuidePanel({
  session,
  actor,
  data,
  workspace,
  personal,
  active,
  show,
  save,
  refresh,
  assign,
  planAction,
  contributionAction,
  pending,
  wait,
  editor,
  reflections,
  notice,
}: Props) {
  const [openForms, register] = useState(0);
  const [error, fail] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const launch = useRef<HTMLButtonElement>(null);
  const paused = useRef(false);
  const week = data.schedule.from;
  const root = '/workspaces/' + workspace;
  const step = active?.step;
  const draft = useGuideDraft(active, show, save, refresh, pending);
  const locked = pending || draft.dirty || openForms > 0;
  const previousWeek = addDays(week, -7);
  const stop = () => {
    paused.current = true;
    fail('');
    draft.reset();
    show(undefined);
  };
  const index = step ? guideStep.options.indexOf(step) : 0;
  const previous = guideStep.options[index - 1],
    next = guideStep.options[index + 1];

  useEffect(() => {
    if (step) heading.current?.focus();
    else if (paused.current) launch.current?.focus();
  }, [step]);
  async function go(target?: WeeklyGuide['step']) {
    if (locked) return;
    draft.reset();
    wait(true);
    fail('');
    try {
      const current = target
        ? await save({ step: target, expectedVersion: active?.version ?? 0 })
        : (await refresh()).guide;
      if (current) show(current);
      else fail(wm.failed);
    } catch (e) {
      fail(e instanceof ApiError && e.status === 409 ? gm.conflict : wm.failed);
    } finally {
      wait(false);
    }
  }
  const failure = error && (
    <div role="alert">
      <p>{error}</p>
      {error === gm.conflict && (
        <Button disabled={pending} onClick={() => void go()}>
          {gm.latest}
        </Button>
      )}
    </div>
  );
  if (!active || !step)
    return (
      <section aria-label={gm.title} className={css.start}>
        <div>
          <h2>{gm.title}</h2>
          <p>{data.guide ? gm.paused : gm.intro}</p>
          <p className={styles.meta}>
            {data.guide ? gm.labels[data.guide.step] : gm.hint}
          </p>
        </div>
        <Button
          ref={launch}
          disabled={pending}
          aria-busy={pending}
          onClick={() => void go(data.guide ? undefined : 'checkin')}
        >
          {data.guide ? gm.resume : gm.start}
        </Button>
        {failure}
        {data.guide && (
          <Agreements week={week} workspace={workspace} session={session} />
        )}
      </section>
    );
  return (
    <section aria-label={gm.title} className={css.guide}>
      <div className={css.header}>
        <strong>{gm.title}</strong>
        {!editor && (
          <Button disabled={locked} onClick={stop}>
            {gm.pause}
          </Button>
        )}
      </div>
      <span className={css.count}>{gm.step(index + 1)}</span>
      <ol className={css.steps}>
        {guideStep.options.map((s, i) => (
          <li key={s} aria-current={step === s ? 'step' : undefined}>
            <span>{i + 1}</span>
            {gm.labels[s]}
          </li>
        ))}
      </ol>
      <h2 tabIndex={-1} ref={heading}>
        {gm.labels[step]}
      </h2>
      {notice && <p role="status">{notice}</p>}
      <DraftGuard.Provider value={register}>
        {editor || (
          <>
            {step === 'checkin' && (
              <>
                {previousWeek >= firstDate && (
                  <Agreements
                    week={previousWeek}
                    session={session}
                    workspace={workspace}
                    previous
                  />
                )}
                <p>{gm.prompts}</p>
                {workspace !== personal && (
                  <WeeklyAnswers
                    actor={actor}
                    workspace={workspace}
                    week={week}
                    members={data.schedule.assignees}
                  />
                )}
                <Latest
                  actor={actor}
                  workspace={workspace}
                  personal={personal}
                />
                {draft.content}
                <div className={css.private}>
                  <h3>{gm.privateTitle}</h3>
                  <p>{gm.privateHint}</p>
                  <Link to={'/workspaces/' + personal + '/week/' + week}>
                    {gm.privateLink}
                  </Link>
                </div>
                <div>
                  <h3>{gm.together}</h3>
                  <p>{gm.shared}</p>
                  {contributionAction}
                </div>
                {reflections}
              </>
            )}
            {step === 'calendar' && (
              <>
                <p>{gm.calendarHint}</p>
                {draft.content}
                <Link to={root + '/family'}>{gm.family}</Link>
                <WeeklyHandoffs
                  week={week}
                  workspace={workspace}
                  slots={data.handoffs ?? []}
                  members={data.schedule.assignees}
                />
                <ScheduleFacts
                  schedule={data.schedule}
                  overlaps={data.overlaps}
                  workspace={workspace}
                />
              </>
            )}
            {step === 'priorities' && data.plan && (
              <>
                <p>{gm.prioritiesHint}</p>
                <details className={css.archive}>
                  <summary>{gm.direction}</summary>
                  <Directions
                    plans={data.directionPlans}
                    week={week}
                    workspace={workspace}
                  />
                  <h3>{gm.goals}</h3>
                  <ul>
                    {data.goals
                      .filter((g) => !g.archived)
                      .map((g) => (
                        <li key={g.id}>{g.title}</li>
                      ))}
                  </ul>
                </details>
                {draft.content}
                <PlanFacts plan={data.plan} />
                <div>{planAction}</div>
              </>
            )}
            {step === 'responsibilities' && (
              <>
                <div>
                  <p>{gm.responsibilitiesHint}</p>
                  <div className={styles.actions}>
                    {workspace !== personal && (
                      <Link to={root + '/responsibilities'}>
                        {responsibility.title}
                      </Link>
                    )}
                    <Link to={root + '/tasks'}>{wm.tasksLink}</Link>
                    <Link to={root + '/projects'}>{gm.projects}</Link>
                  </div>
                </div>
                <WeekProjects
                  actor={actor}
                  workspace={workspace}
                  tasks={data.schedule.tasks}
                />
                {draft.content}
                {!data.schedule.tasks.length && <p>{gm.empty}</p>}
                {data.schedule.tasks.map((task) => (
                  <Responsibility
                    key={task.id}
                    task={task}
                    members={data.schedule.assignees}
                    save={assign}
                  />
                ))}
                <div className={css.private}>
                  <h3>{gm.food}</h3>
                  <div className={styles.actions}>
                    <Link to={root + '/food/week/' + week}>{mm.title}</Link>
                    <Link to={root + '/food/shopping/' + week}>{sm.title}</Link>
                  </div>
                </div>
              </>
            )}
            {step === 'dinners' && (
              <>
                <p>{gm.dinners}</p>
                <Menu
                  embedded
                  id={workspace}
                  session={session}
                  week={week}
                  today={data.schedule.asOf}
                  current={week}
                />
              </>
            )}
            {step === 'groceries' && (
              <>
                <p>{gm.shopping}</p>
                <Shopping
                  embedded
                  id={workspace}
                  session={session}
                  week={week}
                  navigation={null}
                />
              </>
            )}
            {step === 'summary' && (
              <Preview
                session={session}
                workspace={workspace}
                week={week}
                version={active.version}
                pending={pending}
                wait={wait}
                finish={stop}
              />
            )}
            {failure}
            <footer className={css.footer}>
              <p className={styles.meta}>
                {openForms ? gm.finishForm : gm.saved}
              </p>
              <div className={styles.actions}>
                {previous && (
                  <Button disabled={locked} onClick={() => void go(previous)}>
                    {gm.previous}
                  </Button>
                )}
                {next && next !== 'checkin' && (
                  <Button disabled={locked} onClick={() => void go(next)}>
                    {gm.next[next]}
                  </Button>
                )}
              </div>
            </footer>
          </>
        )}
      </DraftGuard.Provider>
    </section>
  );
}

function WeekProjects({
  actor,
  workspace,
  tasks,
}: {
  actor: string;
  workspace: string;
  tasks: WeeklyView['schedule']['tasks'];
}) {
  const ids = new Set(tasks.flatMap((t) => (t.projectId ? [t.projectId] : [])));
  const query = useQuery({
    queryKey: ['weekly-projects', actor, workspace],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + workspace + '/projects',
        projectsRead,
        undefined,
        signal,
      ),
    enabled: ids.size > 0,
    retry: false,
    gcTime: 0,
    networkMode: 'always',
  });
  if (!ids.size || query.isFetching) return null;
  if (query.error)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  return (
    <div className={styles.actions}>
      {query.data?.projects
        .filter((p) => ids.has(p.id) && !p.archived)
        .map((p) => (
          <Link
            key={p.id}
            to={'/workspaces/' + workspace + '/projects/' + p.id}
          >
            {p.title}
          </Link>
        ))}
    </div>
  );
}
