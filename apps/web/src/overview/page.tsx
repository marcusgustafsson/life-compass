import { FoodOverview, type FoodShortcuts } from '../food/dashboard';
import { Revalidation, accessDenied } from '../account/revalidation';
import { WeekBoard } from './week-board';
import { WheelSummary } from '../planning/wheel-summary';
import { WorkspaceHighlights } from './highlights';
import { EverydaySummary } from '../everyday/summary';
import { AnnualSummary } from '../planning/annual-summary';
import { useId, useRef } from 'react';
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
import { workspaceSections } from '../destinations';
import { Icon } from '../ui/icon';
function Tools({ id }: { id: string }) {
  return (
    <div className={styles.tools}>
      {workspaceSections(String(new Date().getFullYear())).map((group) => (
        <div className={styles.toolGroup} key={group.title}>
          <h3>{group.title}</h3>
          <div className={styles.toolLinks}>
            {group.links.map(([path, label, icon]) => (
              <Link key={path} to={'/workspaces/' + id + '/' + path}>
                <Icon name={icon} />
                <span>
                  {path === 'wheel'
                    ? m.wheel
                    : path === 'compass'
                      ? m.compass
                      : label}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
function Card({
  workspace,
  workspaces,
  combined,
  actor,
}: {
  workspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  combined: boolean;
  actor: string;
}) {
  const heading = useId();
  const label = selectorLabel(workspace, workspaces);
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
      <h2 id={heading}>{label}</h2>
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
      <AnnualSummary
        workspace={workspace.id}
        actor={actor}
        disclosureClass={combined ? styles.directory : undefined}
      />
      <EverydaySummary
        workspace={workspace.id}
        actor={actor}
        compact={combined}
      />
      {combined && workspaces.length > 1 ? (
        <details className={styles.directory}>
          <summary aria-label={m.toolsFor(label)}>{m.tools}</summary>
          <Tools id={workspace.id} />
        </details>
      ) : (
        <Tools id={workspace.id} />
      )}
      <div className={styles.actions}>
        {combined ? (
          <Link aria-describedby={heading} to={'/overview/' + workspace.id}>
            {m.open}
          </Link>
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
  const food = useRef<FoodShortcuts>(null);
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
      <Revalidation pending={loading} error={error} fallback={failure}>
        {selected.data && (
          <>
            {target && (
              <WeekBoard
                key={actor + context}
                session={session}
                target={target}
                food={(id, action) => food.current?.(id, action)}
                heading={heading}
                together={together}
                workspaces={workspaces}
              />
            )}
            <FoodOverview
              ref={food}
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
                  workspaces={workspaces}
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
