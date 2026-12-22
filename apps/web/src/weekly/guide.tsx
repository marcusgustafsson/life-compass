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
import { PlanFacts, ScheduleFacts } from './view';
import { Responsibility, type Assign } from './responsibility';
import { gm } from './guide-messages';
import { wm } from './messages';
import css from './guide.module.css';

type Props = {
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
  const [error, fail] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const launch = useRef<HTMLButtonElement>(null);
  const paused = useRef(false);
  const week = data.schedule.from;
  const root = '/workspaces/' + workspace;
  const step = active?.step;
  const index = step ? guideStep.options.indexOf(step) : 0;
  const previous = guideStep.options[index - 1],
    next = guideStep.options[index + 1];

  useEffect(() => {
    if (active) heading.current?.focus();
    else if (paused.current) launch.current?.focus();
  }, [active]);
  async function go(target?: WeeklyGuide['step']) {
    if (pending) return;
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
  if (!step)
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
      </section>
    );
  return (
    <section aria-label={gm.title} className={css.guide}>
      <div className={css.header}>
        <strong>{gm.title}</strong>
        {!editor && (
          <Button
            disabled={pending}
            onClick={() => {
              paused.current = true;
              fail('');
              show(undefined);
            }}
          >
            {gm.pause}
          </Button>
        )}
      </div>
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
      {editor || (
        <>
          {step === 'checkin' && (
            <>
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
              <PlanFacts plan={data.plan} />
              <div>{planAction}</div>
            </>
          )}
          {step === 'responsibilities' && (
            <>
              <div>
                <p>{gm.responsibilitiesHint}</p>
                <Link to={root + '/tasks'}>{wm.tasksLink}</Link>
              </div>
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
          {failure}
          <footer className={css.footer}>
            <p className={styles.meta}>{gm.saved}</p>
            <div className={styles.actions}>
              {previous && (
                <Button disabled={pending} onClick={() => void go(previous)}>
                  {gm.previous}
                </Button>
              )}
              {next && next !== 'checkin' && (
                <Button disabled={pending} onClick={() => void go(next)}>
                  {gm.next[next]}
                </Button>
              )}
            </div>
          </footer>
        </>
      )}
    </section>
  );
}
