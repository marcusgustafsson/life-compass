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
import { Loading, ErrorNotice } from '../account/shared';
import { m } from './messages';
import styles from './overview.module.css';
import coast from '../assets/nordic-coast.png';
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
      <div className={styles.tools}>
        {(
          [
            ['compass', m.compass, 'compass'],
            ['wheel', m.wheel, 'wheel'],
            ['year/' + new Date().getFullYear(), a.annual, 'calendar'],
            ['goals', gm.title, 'goal'],
            ['tasks', em.tasks, 'tasks'],
            ['projects', em.projects, 'project'],
            ['calendar', cm.title, 'calendar'],
            ['week', wm.title, 'calendar'],
            ['reminders', nm.title, 'bell'],
            ['finance', fm.title, 'finance'],
            ['recurrence', rm.title, 'repeat'],
            ['shared', m.shared, 'shared'],
          ] satisfies [string, string, IconName][]
        ).map(([path, label, icon]) => (
          <Link key={path} to={'/workspaces/' + workspace.id + '/' + path}>
            <Icon name={icon} />
            <span>{label}</span>
          </Link>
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
      <AnnualSummary workspace={workspace.id} actor={actor} />
      <EverydaySummary workspace={workspace.id} actor={actor} />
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
  const error = selected.error ?? choices.error;
  if (error) {
    const denied =
      error instanceof ApiError && [400, 404].includes(error.status);
    return (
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
      <div className={styles.toolbar}>
        <Select
          label={m.selector}
          hint={m.selectorHint}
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
      {loading ? (
        <Loading />
      ) : (
        <>
          <header className={styles.hero}>
            <div className={styles.heroContent}>
              <span className={styles.kicker}>{m.kicker}</span>
              <h1>{heading}</h1>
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
              src={coast}
              alt=""
              width="1680"
              height="940"
            />
          </header>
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
