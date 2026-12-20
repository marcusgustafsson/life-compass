import { Reviews } from './reviews';
import { Milestones } from './milestones';
import { useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Field } from '@kompass/design-system';
import {
  annualRead,
  annualPlan,
  goalsSchema,
  goalSchema,
  year as yearSchema,
  type AnnualPlan,
  type Goal,
} from '@kompass/contracts/annual';
import { compassSchema } from '@kompass/contracts/planning';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation } from '../account/revalidation';
import { WorkspaceFrame, ReadError, SaveForm, styles } from './shared';
import { PlanForm, GoalForm } from './annual-forms';
import { a, mi } from './annual-messages';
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
  const navigate = useNavigate(),
    root = '/api/workspaces/' + id,
    endpoint = root + '/plans/' + year;
  const query = useQuery({
    queryKey: ['annual', session.user!.id, id, year],
    queryFn: async ({ signal }) => {
      const [annual, goals, compass] = await Promise.all([
        api(endpoint, annualRead, undefined, signal),
        api(root + '/goals', goalsSchema, undefined, signal),
        api(root + '/compass', compassSchema, undefined, signal),
      ]);
      return { ...annual, allGoals: goals.goals, areas: compass.items };
    },
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const [planEditor, setPlanEditor] = useState<AnnualPlan | null>(),
    [goalEditor, setGoalEditor] = useState<Goal | null>(),
    [showArchived, setShowArchived] = useState(false);
  const refresh = async () => {
    const result = await query.refetch();
    if (result.error) throw result.error;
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
      <h1>{a.title(year)}</h1>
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
      {planEditor !== undefined ? (
        <PlanForm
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
            setPlanEditor(undefined);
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
      <section className={styles.page}>
        <h2>{a.goals}</h2>
        <p>{a.goalHint}</p>
        {goalEditor !== undefined ? (
          <GoalForm
            key={(goalEditor?.id ?? 'new') + '-' + goalEditor?.version}
            goal={goalEditor}
            areas={areas}
            cancel={() => setGoalEditor(undefined)}
            reload={async () => {
              const fresh = await refresh();
              setGoalEditor(
                fresh.allGoals.find((g) => g.id === goalEditor?.id) ?? null,
              );
            }}
            save={async (input) => {
              await api(
                root +
                  '/goals' +
                  (goalEditor ? '/' + goalEditor.id + '/edit' : ''),
                goalSchema,
                post(
                  goalEditor
                    ? {
                        ...input,
                        archived: goalEditor.archived,
                        expectedVersion: goalEditor.version,
                      }
                    : input,
                ),
              );
              setGoalEditor(undefined);
              await refresh();
            }}
          />
        ) : (
          <Button onClick={() => setGoalEditor(null)}>{a.newGoal}</Button>
        )}
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          {a.showArchived}
        </label>
        {!allGoals.length && <p>{a.noGoals}</p>}
        <div className={styles.cards}>
          {allGoals
            .filter((g) => showArchived || !g.archived)
            .map((g) => {
              const linked = goals.some((x) => x.id === g.id);
              return (
                <article
                  aria-label={g.title}
                  key={g.id}
                  className={styles.card}
                >
                  <h3>{g.title}</h3>
                  <p className={styles.meta}>
                    {a.types[g.type]} · {a.statuses[g.status]}
                    {g.archived ? ' · ' + a.archived : ''}
                  </p>
                  <p>{linked ? a.linked : a.unlinked}</p>
                  <p className={styles.text}>{g.description}</p>
                  <p className={styles.text}>{g.motivation}</p>
                  <p className={styles.text}>{g.progressNote}</p>
                  {g.type === 'numeric' ? (
                    <p>
                      {g.current} / {g.target} {g.unit} · {g.progress.percent} %
                    </p>
                  ) : (
                    <p>
                      {g.type === 'qualitative'
                        ? a.noMetric
                        : a.milestoneMetric +
                          ' ' +
                          mi.progress(
                            g.progress.completed ?? 0,
                            g.progress.eligible ?? 0,
                            g.progress.paused ?? 0,
                            g.progress.percent,
                          )}
                    </p>
                  )}
                  <div className={styles.page}>
                    <Button onClick={() => setGoalEditor(g)}>
                      {a.editGoal}
                    </Button>
                    {plan && (!g.archived || linked) && (
                      <SaveForm
                        key={'link' + plan.version}
                        label={linked ? a.detach : a.attach}
                        reload={async () => {
                          await refresh();
                        }}
                        action={async () => {
                          await api(
                            endpoint + '/goals',
                            annualPlan,
                            post({
                              goalId: g.id,
                              attached: !linked,
                              expectedVersion: plan.version,
                            }),
                          );
                          await refresh();
                        }}
                      />
                    )}
                    <SaveForm
                      key={'archive' + g.version}
                      label={g.archived ? a.restore : a.archive}
                      reload={async () => {
                        await refresh();
                      }}
                      action={async () => {
                        await api(
                          root + '/goals/' + g.id + '/edit',
                          goalSchema,
                          post({
                            ...g,
                            archived: !g.archived,
                            expectedVersion: g.version,
                          }),
                        );
                        await refresh();
                      }}
                    />
                  </div>
                </article>
              );
            })}
        </div>
      </section>
      {plan && (
        <Milestones
          plan={plan}
          goals={allGoals}
          areas={areas}
          session={session}
          changed={refresh}
        />
      )}
      {plan && (
        <Reviews
          plan={plan}
          session={session}
          latestPlan={async () => (await refresh()).plan!}
        />
      )}
    </Revalidation>
  );
}
