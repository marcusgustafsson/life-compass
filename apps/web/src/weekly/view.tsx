import { useId } from 'react';
import { Link } from 'react-router';
import type {
  WeeklyPlan,
  WeeklyView,
  WeeklyReviewPreview,
} from '@kompass/contracts/weekly';
import { weekRange } from '@kompass/contracts/weekly';
import type { CalendarEvent } from '@kompass/contracts/calendar';
import { addDays, calendarPath } from '../calendar/dates';
import { cm } from '../calendar/messages';
import { em } from '../everyday/messages';
import { styles } from '../planning/shared';
import { wm } from './messages';
import css from './styles.module.css';
type Snapshot = WeeklyReviewPreview['snapshot'];
export function PlanFacts({ plan }: { plan: WeeklyPlan }) {
  return (
    <div className={css.stack}>
      {(
        [
          [wm.reflection, plan.reflection],
          [wm.focus, plan.focus],
          [wm.recovery, plan.recovery],
        ] as const
      ).map(
        ([label, text]) =>
          text && (
            <div key={label}>
              <h3>{label}</h3>
              <p className={css.notes}>{text}</p>
            </div>
          ),
      )}
      <div>
        <h3>{wm.priorities}</h3>
        {!plan.priorities.length && <p>{wm.noPriorities}</p>}
        <ol className={styles.list}>
          {plan.priorities.map((priority) => (
            <li key={priority.id}>
              <article aria-label={priority.title} className={styles.row}>
                <h3>{priority.title}</h3>
                {priority.why && <p className={css.notes}>{priority.why}</p>}
                {[
                  priority.areaTitle,
                  priority.roleTitle,
                  priority.valueTitle,
                  priority.goalTitle,
                ].some(Boolean) && (
                  <p className={styles.meta}>
                    {[
                      priority.areaTitle,
                      priority.roleTitle,
                      priority.valueTitle,
                      priority.goalTitle,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </article>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
export function Directions({
  plans,
  week,
  workspace,
}: {
  plans: WeeklyView['directionPlans'];
  week: string;
  workspace?: string;
}) {
  const heading = useId(),
    range = weekRange(week);
  return (
    <section aria-labelledby={heading} className={css.stack}>
      <h2 id={heading}>{wm.direction}</h2>
      {!plans.length && <p>{wm.noDirection}</p>}
      {plans.map((plan) => {
        const firstQuarter =
          plan.year === Number(week.slice(0, 4))
            ? Math.floor((Number(week.slice(5, 7)) - 1) / 3) + 1
            : 1;
        const lastQuarter =
          plan.year === Number(range.lastDate.slice(0, 4))
            ? Math.floor((Number(range.lastDate.slice(5, 7)) - 1) / 3) + 1
            : 4;
        return (
          <div key={plan.id}>
            <h3>
              {workspace ? (
                <Link to={'/workspaces/' + workspace + '/year/' + plan.year}>
                  {wm.annual(plan.year)}
                </Link>
              ) : (
                wm.annual(plan.year)
              )}
            </h3>
            {plan.theme && <p className={css.notes}>{plan.theme}</p>}
            {plan.priorities && <p className={css.notes}>{plan.priorities}</p>}
            {plan.quarters
              .filter(
                (q) => q.quarter >= firstQuarter && q.quarter <= lastQuarter,
              )
              .map(
                (q) =>
                  (q.theme || q.priorities) && (
                    <div key={q.quarter}>
                      <h4>{wm.quarter(q.quarter)}</h4>
                      <p className={css.notes}>{q.theme}</p>
                      <p className={css.notes}>{q.priorities}</p>
                    </div>
                  ),
              )}
          </div>
        );
      })}
    </section>
  );
}
function eventTime(event: CalendarEvent) {
  if (event.kind === 'all_day')
    return event.startDate + ' – ' + addDays(event.endDate, -1);
  return (
    event.display.localStart.replace('T', ' ') +
    ' UTC' +
    event.display.startOffset +
    ' – ' +
    event.display.localEnd.replace('T', ' ') +
    ' UTC' +
    event.display.endOffset +
    ' · ' +
    event.display.timeZone
  );
}
export function ScheduleFacts({
  schedule,
  overlaps,
  workspace,
}: {
  schedule: Snapshot['schedule'];
  overlaps: Snapshot['overlaps'];
  workspace?: string;
}) {
  const heading = useId(),
    overlapHeading = useId();
  return (
    <section aria-labelledby={heading} className={css.stack}>
      <h2 id={heading}>{wm.schedule}</h2>
      <p>{wm.scheduleHint}</p>
      {workspace && (
        <div className={styles.actions}>
          <Link to={calendarPath(workspace, schedule.from, 'week')}>
            {wm.calendarLink}
          </Link>
          <Link to={'/workspaces/' + workspace + '/tasks'}>{wm.tasksLink}</Link>
        </div>
      )}
      {!schedule.events.length &&
        !schedule.tasks.length &&
        !schedule.milestones.length && <p>{wm.noSchedule}</p>}
      {!!schedule.events.length && (
        <ul className={css.facts}>
          {schedule.events.map((event) => (
            <li key={event.id}>
              <strong>{event.title}</strong>
              <span>{eventTime(event)}</span>
              {event.kind === 'timed' &&
                event.timeZone !== event.display.timeZone && (
                  <span>
                    {cm.sourceZone}: {event.localStart.replace('T', ' ')} ·{' '}
                    {event.timeZone}
                  </span>
                )}
            </li>
          ))}
        </ul>
      )}
      {!!schedule.tasks.length && (
        <div>
          <h3>{wm.tasks}</h3>
          <ul className={css.facts}>
            {schedule.tasks.map((task) => (
              <li key={task.id}>
                <strong>{task.title}</strong>
                <span>
                  {task.plannedDate} · {em.statuses[task.status]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!schedule.milestones.length && (
        <div>
          <h3>{wm.milestones}</h3>
          <ul className={css.facts}>
            {schedule.milestones.map((milestone) => (
              <li key={milestone.id}>
                <strong>{milestone.title}</strong>
                <span>{milestone.targetDate}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!overlaps.total && (
        <section aria-labelledby={overlapHeading}>
          <h3 id={overlapHeading}>{wm.overlaps}</h3>
          <p>{wm.overlapCount(overlaps.total)}</p>
          <ul className={css.facts}>
            {overlaps.pairs.map((pair) => (
              <li key={pair.firstId + pair.secondId}>
                {
                  schedule.events.find((event) => event.id === pair.firstId)
                    ?.title
                }{' '}
                ·{' '}
                {
                  schedule.events.find((event) => event.id === pair.secondId)
                    ?.title
                }
                {pair.intervals.map((interval) => (
                  <span key={interval.startAt}>
                    {wm.overlapTime(interval.startAt, interval.endAt)}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          {overlaps.total > overlaps.pairs.length && <p>{wm.overlapLimit}</p>}
        </section>
      )}
    </section>
  );
}
export function SnapshotFacts({ snapshot }: { snapshot: Snapshot }) {
  return (
    <div className={css.snapshot}>
      <PlanFacts plan={snapshot.plan} />
      <Directions
        plans={snapshot.directionPlans}
        week={snapshot.plan.weekStart}
      />
      {!!snapshot.goals.length && (
        <section>
          <h3>{wm.linkedGoals}</h3>
          <ul className={css.facts}>
            {snapshot.goals.map((goal) => (
              <li key={goal.id}>
                {goal.title}
                {goal.progress.percent !== null && (
                  <span>{goal.progress.percent}%</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!snapshot.contributions.length && (
        <section>
          <h3>{wm.contributionTitle}</h3>
          {snapshot.contributions.map((contribution) => (
            <div key={contribution.id}>
              <h4>{contribution.authorName}</h4>
              <p className={css.notes}>{contribution.body}</p>
            </div>
          ))}
        </section>
      )}
      <ScheduleFacts
        schedule={snapshot.schedule}
        overlaps={snapshot.overlaps}
      />
      <div>
        <h3>{wm.conclusion}</h3>
        <p className={css.notes}>{snapshot.conclusion}</p>
        <h3>{wm.nextSteps}</h3>
        <p className={css.notes}>{snapshot.nextSteps}</p>
      </div>
    </div>
  );
}
