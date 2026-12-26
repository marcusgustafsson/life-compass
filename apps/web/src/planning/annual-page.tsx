import { d } from '../direction/messages';
import { dates, FamilyDates } from '../family/year';
import { calendarPath } from '../calendar/dates';
import { PageHeading } from '../page-help';
import { MissionSummary } from '../planning/mission';
import { Reviews } from './reviews';
import { Milestones } from './milestones';
import { GoalPanel } from './goal-panel';
import { Link, useParams, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { Button, Field } from '@kompass/design-system';
import {
  annualView,
  annualPlan,
  year as yearSchema,
  type AnnualPlan,
} from '@kompass/contracts/annual';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { WorkspaceFrame, ReadError, styles, useEditor } from './shared';
import { PlanForm } from './annual-forms';
import { a } from './annual-messages';
export function AnnualPage({ session }: { session: Session }) {
  const { year = '' } = useParams();
  return (
    <WorkspaceFrame session={session}>
      {(id) =>
        yearSchema.safeParse(Number(year)).success && /^\d{4}$/.test(year) ? (
          <Annual
            key={id + year}
            id={id}
            year={Number(year)}
            session={session}
          />
        ) : (
          <p role="alert">{a.invalidYear}</p>
        )
      }
    </WorkspaceFrame>
  );
}
function Annual({
  id,
  year,
  session,
}: {
  id: string;
  year: number;
  session: Session;
}) {
  const yearInput = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const navigate = useNavigate(),
    root = '/api/workspaces/' + id,
    endpoint = root + '/plans/' + year;
  const query = useQuery({
    queryKey: ['annual', session.user!.id, id, year],
    queryFn: ({ signal }) =>
      api(endpoint + '/view', annualView, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const {
    value: planEditor,
    open: setPlanEditor,
    finish: finishPlan,
  } = useEditor<AnnualPlan | null>();
  const refresh = async () => {
    const history = { queryKey: ['goal-history', session.user!.id, id] };
    await client.cancelQueries(history);
    const [result] = await Promise.all([
      query.refetch(),
      client.invalidateQueries(history),
    ]);
    if (result.error) {
      if (accessDenied(result.error))
        window.dispatchEvent(new Event(accessChanged));
      throw result.error;
    }
    return result.data!;
  };
  const post = (body: object) => ({
    method: 'POST' as const,
    csrf: session.csrfToken,
    body,
  });
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  const { plan, goals, allGoals, areas } = query.data;
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={
        query.error ? (
          <ReadError error={query.error} retry={() => void query.refetch()} />
        ) : undefined
      }
    >
      <PageHeading firstStep={yearInput}>{a.title(year)}</PageHeading>
      <MissionSummary
        actor={session.user!.id}
        workspace={id}
        personal={id === session.user!.personalWorkspaceId}
      />
      <p className={styles.lead}>{a.intro}</p>
      <form
        className={styles.actions}
        onSubmit={(e) => {
          e.preventDefault();
          navigate(
            '/workspaces/' +
              id +
              '/year/' +
              new FormData(e.currentTarget).get('year'),
          );
        }}
      >
        <Field
          ref={yearInput}
          label={a.year}
          name="year"
          type="number"
          min={1900}
          max={2200}
          required
          defaultValue={year}
        />
        <Button type="submit">{a.showYear}</Button>
      </form>
      {!!query.data.recurringEvents?.length && (
        <details className={styles.card}>
          <summary>
            {d.recurring} · {query.data.recurringEvents.length}
          </summary>
          <ul>
            {query.data.recurringEvents.map((event) => (
              <li key={event.eventId}>
                {dates(event)} ·{' '}
                <Link to={calendarPath(id, event.startDate, 'day')}>
                  {event.title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!plan && <FamilyDates id={id} events={query.data.familyEvents ?? []} />}
      {planEditor !== undefined ? (
        <PlanForm
          scope={{ actor: session.user!.id, workspace: id }}
          key={planEditor?.version ?? 'new'}
          plan={planEditor}
          cancel={() => setPlanEditor(undefined)}
          reload={async () => setPlanEditor((await refresh()).plan)}
          save={async (input) => {
            await api(
              endpoint + (planEditor ? '/edit' : ''),
              annualPlan,
              post(
                planEditor
                  ? { ...input, expectedVersion: planEditor.version }
                  : input,
              ),
            );
            finishPlan();
            await refresh();
          }}
        />
      ) : plan ? (
        <section className={styles.card}>
          <h2>{plan.theme || a.title(year)}</h2>
          {(['vision', 'priorities', 'more', 'less'] as const).map(
            (k) =>
              plan[k] && (
                <p key={k} className={styles.text}>
                  <strong>{a[k]}: </strong>
                  {plan[k]}
                </p>
              ),
          )}
          <p className={styles.meta}>
            {a.timeZone}: {plan.timeZone}
          </p>
          <Button onClick={() => setPlanEditor(plan)}>{a.edit}</Button>
        </section>
      ) : (
        <section className={styles.card}>
          <p>{a.empty}</p>
          <Button onClick={() => setPlanEditor(null)}>{a.create}</Button>
        </section>
      )}
      {plan && (
        <div className={styles.cards}>
          {plan.quarters.map((q) => (
            <section className={styles.card} key={q.quarter}>
              <h2>{a.quarter(q.quarter)}</h2>
              <p className={styles.text}>{q.theme}</p>
              <p className={styles.text}>{q.priorities}</p>
            </section>
          ))}
        </div>
      )}
      <GoalPanel
        id={id}
        session={session}
        plan={plan}
        goals={goals}
        allGoals={allGoals}
        areas={areas}
        assignees={query.data.assignees}
        refresh={refresh}
      />
      {plan && (
        <Milestones
          familyEvents={query.data.familyEvents ?? []}
          plan={plan}
          goals={allGoals}
          areas={areas}
          session={session}
          data={query.data.milestoneData!}
          refreshView={refresh}
        />
      )}
      {plan && (
        <Reviews
          plan={plan}
          session={session}
          data={query.data.reviewData}
          refreshView={refresh}
        />
      )}
    </Revalidation>
  );
}
