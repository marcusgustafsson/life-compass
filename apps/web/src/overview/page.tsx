import { FoodOverview } from '../food/dashboard';
import { Revalidation, accessDenied } from '../account/revalidation';
import { TaskChecklist } from './task-checklist';
import { x as exerciseMessages } from '../planning/exercise-messages';
import { WheelSummary } from '../planning/wheel-summary';
import { MissionSummary } from '../planning/mission';
import { f } from '../food/messages';
import { WorkspaceHighlights } from './highlights';
import { fm } from '../finance/messages';
import { nm } from '../reminders/messages';
import { wm } from '../weekly/messages';
import { rm } from '../recurrence/messages';
import { cm } from '../calendar/messages';
import { EverydaySummary } from '../everyday/summary';
import { em } from '../everyday/messages';
import { gm } from '../planning/goal-messages';
import { AnnualSummary } from '../planning/annual-summary';
import { a } from '../planning/annual-messages';
import { useId } from 'react';
import {
  selectorLabel,
  title,
  type WorkspaceView,
} from '../workspace-navigation';
import { Link } from 'react-router';

import { type WorkspaceSummary } from '@kompass/contracts/overview';
import type { Session } from '@kompass/contracts/accounts';
import { ApiError } from '../account/api';
import { ErrorNotice } from '../account/shared';
import { m } from './messages';
import styles from './overview.module.css';
import scene from '../assets/warm-journal.jpg';
import { Icon, type IconName } from '../ui/icon';
function Card({
  workspace,
  combined,
  actor,
}: {
  workspace: WorkspaceSummary;
  combined: boolean;
  actor: string;
}) {
  const heading = useId();
  return (
    <article
      aria-labelledby={heading}
      className={styles.card}
      data-kind={workspace.kind}
    >
      <span className={styles.eyebrow}>
        <Icon name={workspace.kind === 'personal' ? 'lock' : 'people'} />
        {workspace.kind === 'personal' ? m.privateLabel : m.groupLabel}
      </span>
      <h2 id={heading}>{title(workspace)}</h2>
      <div className={styles.meta}>
        <span>{workspace.role === 'owner' ? m.owner : m.member}</span>
        <span>{m.people(workspace.memberCount)}</span>
      </div>
      <p>{workspace.kind === 'personal' ? m.privateNote : m.groupNote}</p>
      {combined && workspace.kind === 'group' && (
        <Link
          className={styles.groupExercise}
          to={'/workspaces/' + workspace.id + '/compass?exercises=1'}
        >
          {m.groupExercises}
          <Icon name="arrow" />
        </Link>
      )}
      <MissionSummary
        actor={actor}
        workspace={workspace.id}
        personal={workspace.kind === 'personal'}
        dashboard
      />
      {!combined && (
        <WheelSummary
          actor={actor}
          workspace={workspace.id}
          personal={workspace.kind === 'personal'}
        />
      )}
      {!combined && (
        <WorkspaceHighlights
          key={workspace.id}
          workspace={workspace.id}
          actor={actor}
        />
      )}
      <AnnualSummary workspace={workspace.id} actor={actor} />
      <EverydaySummary workspace={workspace.id} actor={actor} />
      <div className={styles.tools}>
        {(
          [
            {
              title: m.direction,
              links: [
                ['compass', m.compass, 'compass'],
                ['wheel', m.wheel, 'wheel'],
                ['year/' + new Date().getFullYear(), a.annual, 'calendar'],
                ['goals', gm.title, 'goal'],
              ],
            },
            {
              title: m.everyday,
              links: [
                ['tasks', em.tasks, 'tasks'],
                ['projects', em.projects, 'project'],
                ['calendar', cm.title, 'calendar'],
                ['week', wm.title, 'calendar'],
                ['food', f.title, 'food'],
              ],
            },
            {
              title: m.balance,
              links: [
                ['reminders', nm.title, 'bell'],
                ['finance', fm.title, 'finance'],
                ['recurrence', rm.title, 'repeat'],
                ['shared', m.shared, 'shared'],
              ],
            },
          ] satisfies { title: string; links: [string, string, IconName][] }[]
        ).map((group) => (
          <div className={styles.toolGroup} key={group.title}>
            <h3>{group.title}</h3>
            <div className={styles.toolLinks}>
              {group.links.map(([path, label, icon]) => (
                <Link
                  key={path}
                  to={'/workspaces/' + workspace.id + '/' + path}
                >
                  <Icon name={icon} />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className={styles.actions}>
        {combined ? (
          <Link to={'/overview/' + workspace.id}>{m.open}</Link>
        ) : workspace.kind === 'personal' ? (
          <Link to="/account">{m.account}</Link>
        ) : (
          <Link to={'/groups/' + workspace.groupId}>{m.members}</Link>
        )}
      </div>
    </article>
  );
}
export function OverviewPage({
  session,
  view,
}: {
  session: Session;
  view: WorkspaceView;
}) {
  const actor = session.user!.id;
  const { context, selected, choices, loading } = view;
  const error =
    [selected.error, choices.error].find(accessDenied) ?? view.error;
  let failure;
  if (error) {
    const denied =
      error instanceof ApiError && [400, 404].includes(error.status);
    failure = (
      <div className={styles.page}>
        <h1>{denied ? m.deniedTitle : m.errorTitle}</h1>
        {denied ? (
          <p role="alert">{m.unavailable}</p>
        ) : (
          <ErrorNotice
            error={error}
            retry={() => {
              void selected.refetch();
              if (context !== 'all') void choices.refetch();
            }}
          />
        )}
        <Link to="/overview">{m.back}</Link>
      </div>
    );
  }
  const workspaces = selected.data?.workspaces ?? [];
  const current = workspaces[0];
  const target =
    context === 'all' ? workspaces.find((w) => w.kind === 'personal') : current;
  const groups = workspaces.filter((w) => w.kind === 'group');
  const together =
    context === 'all' && groups.length === 1 ? groups[0] : undefined;
  const heading =
    context === 'all' ? m.combined : current ? title(current) : m.overview;
  return (
    <div className={styles.page}>
      <span className={styles.kicker}>{m.kicker}</span>
      <Revalidation pending={loading} error={error} fallback={failure}>
        {selected.data && (
          <>
            <header className={styles.hero}>
              <div className={styles.heroContent}>
                <h1>{heading}</h1>
                <p className={styles.heroAccent}>{m.heroAccent}</p>
                <p className={styles.lead}>
                  {context === 'all'
                    ? together
                      ? m.togetherLead(together.name)
                      : m.combinedLead
                    : current?.kind === 'personal'
                      ? m.personalLead
                      : m.groupLead}
                </p>
                {target && (
                  <div className={styles.heroLinks}>
                    <Link
                      className={styles.primaryLink}
                      to={'/workspaces/' + target.id + '/compass?exercises=1'}
                    >
                      {exerciseMessages.heading}
                      <Icon name="arrow" />
                    </Link>
                    {together && (
                      <Link
                        className={styles.weekLink}
                        aria-label={m.together(together.name)}
                        to={
                          '/workspaces/' + together.id + '/compass?exercises=1'
                        }
                      >
                        {m.togetherLabel}
                        <Icon name="people" />
                      </Link>
                    )}
                    <Link
                      className={styles.weekLink}
                      to={'/workspaces/' + target.id + '/week'}
                    >
                      {m.planWeek}
                      <Icon name="calendar" />
                    </Link>
                  </div>
                )}
              </div>
              <img
                className={styles.scene}
                data-scene="overview"
                src={scene}
                alt=""
                width="1536"
                height="1024"
              />
            </header>
            {target && (
              <TaskChecklist
                key={'tasks:' + actor + context}
                session={session}
                initial={target}
                workspaces={workspaces}
              />
            )}
            <FoodOverview
              key={'food:' + actor + context}
              session={session}
              choices={workspaces.map((w) => ({
                id: w.id,
                kind: w.kind,
                label: selectorLabel(w, workspaces),
              }))}
            />
            <section aria-label={m.workspaces} className={styles.cards}>
              {workspaces.map((workspace) => (
                <Card
                  actor={actor}
                  key={workspace.id}
                  workspace={workspace}
                  combined={context === 'all'}
                />
              ))}
            </section>
            <section className={styles.next}>
              <h2>{m.nextTitle}</h2>
              <p>{m.next}</p>
              <div className={styles.actions}>
                <Link to="/groups">{m.manageGroups}</Link>
              </div>
            </section>
          </>
        )}
      </Revalidation>
    </div>
  );
}
