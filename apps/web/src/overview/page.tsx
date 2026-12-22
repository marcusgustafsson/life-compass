import { FoodOverview } from '../food/dashboard';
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
import { useEffect, useId } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { Select } from '@kompass/design-system';
import {
  overviewSchema,
  type WorkspaceSummary,
} from '@kompass/contracts/overview';
import type { Session } from '@kompass/contracts/accounts';
import { api, ApiError } from '../account/api';
import { ErrorNotice } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { m } from './messages';
import styles from './overview.module.css';
import scene from '../assets/warm-journal.jpg';
import { Icon, type IconName } from '../ui/icon';
const title = (workspace: WorkspaceSummary) =>
  workspace.kind === 'personal' ? m.personal : workspace.name;
function selectorLabel(
  workspace: WorkspaceSummary,
  choices: WorkspaceSummary[],
) {
  if (workspace.kind === 'personal') return m.personal;
  const duplicate =
    choices.filter((w) => title(w) === workspace.name).length > 1;
  if (!duplicate) return workspace.name;
  const short = workspace.id.slice(0, 8);
  return (
    workspace.name +
    ' · ' +
    (choices.some((w) => w.id !== workspace.id && w.id.startsWith(short))
      ? workspace.id
      : short)
  );
}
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
export function OverviewPage({ session }: { session: Session }) {
  const { id } = useParams();
  const context = id ?? 'all';
  const actor = session.user!.id;
  const navigate = useNavigate();
  const client = useQueryClient();
  const selected = useQuery({
    queryKey: ['overview', actor, context],
    queryFn: ({ signal }) =>
      api(
        '/api/overview' + (id ? '/' + encodeURIComponent(id) : ''),
        overviewSchema,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const choiceQuery = useQuery({
    queryKey: ['overview', actor, 'choices', context],
    queryFn: ({ signal }) =>
      api('/api/overview', overviewSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    enabled: context !== 'all' && !selected.isError,
  });
  const choices = context === 'all' ? selected : choiceQuery;
  useEffect(() => {
    if (selected.isError) {
      const otherContexts = {
        predicate: (q: { queryKey: readonly unknown[] }) =>
          q.queryKey[0] === 'overview' &&
          q.queryKey[1] === actor &&
          q.queryKey[2] !== context,
      };
      void client
        .cancelQueries(otherContexts)
        .then(() => client.removeQueries(otherContexts));
    }
  }, [selected.isError, selected.error, client, actor, context]);
  const error =
    [selected.error, choices.error].find(accessDenied) ??
    selected.error ??
    choices.error;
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
  const choicesLoading = choices.isPending || choices.isFetching;
  const available = !choicesLoading ? (choices.data?.workspaces ?? []) : [];
  const workspaces = selected.data?.workspaces ?? [];
  const loading = choicesLoading || selected.isPending || selected.isFetching;
  const current = !loading ? workspaces[0] : undefined;
  const heading =
    context === 'all' ? m.combined : current ? title(current) : m.overview;
  return (
    <div className={styles.page}>
      {!error && (
        <div className={styles.topbar}>
          <span className={styles.kicker}>{m.kicker}</span>
          <div className={styles.toolbar}>
            <Select
              label={m.selector}
              value={context}
              aria-busy={choicesLoading}
              onChange={(event) =>
                void navigate(
                  event.target.value === 'all'
                    ? '/overview'
                    : '/overview/' + event.target.value,
                )
              }
            >
              {choicesLoading ? (
                <option value={context}>{m.loadingChoices}</option>
              ) : (
                <>
                  <option value="all">{m.combined}</option>
                  {available.map((w) => (
                    <option key={w.id} value={w.id}>
                      {selectorLabel(w, available)}
                    </option>
                  ))}
                </>
              )}
            </Select>
          </div>
        </div>
      )}
      {!error && !loading && (
        <header className={styles.hero}>
          <div className={styles.heroContent}>
            <h1>{heading}</h1>
            <p className={styles.heroAccent}>{m.heroAccent}</p>
            <p className={styles.lead}>
              {context === 'all'
                ? m.combinedLead
                : current?.kind === 'personal'
                  ? m.personalLead
                  : m.groupLead}
            </p>
            {(context !== 'all'
              ? current
              : workspaces.find((w) => w.kind === 'personal')) && (
              <Link
                className={styles.primaryLink}
                to={
                  '/workspaces/' +
                  (context !== 'all'
                    ? current!.id
                    : workspaces.find((w) => w.kind === 'personal')!.id) +
                  '/week'
                }
              >
                {m.planWeek}
                <Icon name="arrow" />
              </Link>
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
      )}
      <Revalidation pending={loading} error={error} fallback={failure}>
        {selected.data && (
          <FoodOverview
            key={context}
            session={session}
            choices={workspaces.map((w) => ({
              id: w.id,
              kind: w.kind,
              label: selectorLabel(w, workspaces),
            }))}
          />
        )}
      </Revalidation>
      {!error && !loading && (
        <>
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
    </div>
  );
}
