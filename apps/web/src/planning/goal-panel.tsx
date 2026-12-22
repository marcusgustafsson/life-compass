import { Link } from 'react-router';
import { em } from '../everyday/messages';
import { useState } from 'react';
import type { Session } from '@kompass/contracts/accounts';
import type { CompassItem } from '@kompass/contracts/planning';
import {
  annualPlan,
  goalSchema,
  type AnnualPlan,
  type Goal,
} from '@kompass/contracts/annual';
import { Button } from '@kompass/design-system';
import { api } from '../account/api';
import { SaveForm, styles, useEditor } from './shared';
import { GoalForm } from './annual-forms';
import { GoalMetrics, GoalHistory } from './goal-history';
import { a } from './annual-messages';
export function GoalPanel({
  id,
  session,
  plan,
  goals,
  allGoals,
  areas,
  assignees,
  refresh,
}: {
  id: string;
  session: Session;
  plan: AnnualPlan | null;
  goals: Goal[];
  allGoals: Goal[];
  areas: CompassItem[];
  assignees: { id: string; name: string }[];
  refresh: () => Promise<{ allGoals: Goal[] }>;
}) {
  const root = '/api/workspaces/' + id,
    endpoint = root + '/plans/' + plan?.year;
  const {
    value: goalEditor,
    open: setGoalEditor,
    finish: finishGoal,
  } = useEditor<Goal | null>();
  const [showArchived, setShowArchived] = useState(false);
  const post = (body: object) => ({
    method: 'POST' as const,
    csrf: session.csrfToken,
    body,
  });
  return (
    <section className={styles.page}>
      <h2>{a.goals}</h2>
      <p>{a.goalHint}</p>
      {goalEditor !== undefined ? (
        <GoalForm
          scope={{ actor: session.user!.id, workspace: id }}
          key={(goalEditor?.id ?? 'new') + '-' + goalEditor?.version}
          goal={goalEditor}
          areas={areas}
          assignees={assignees}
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
            finishGoal();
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
              <article aria-label={g.title} key={g.id} className={styles.card}>
                <h3>{g.title}</h3>
                <p className={styles.meta}>
                  {a.types[g.type]} · {a.statuses[g.status]}
                  {g.archived ? ' · ' + a.archived : ''}
                </p>
                {plan && <p>{linked ? a.linked : a.unlinked}</p>}
                <p className={styles.text}>{g.description}</p>
                <p className={styles.text}>{g.motivation}</p>
                <p className={styles.text}>{g.progressNote}</p>
                <GoalMetrics goal={g} />
                <div className={styles.page}>
                  <GoalHistory id={id} session={session} goalId={g.id} />
                  <Link to={'/workspaces/' + id + '/tasks?goal=' + g.id}>
                    {em.linkedTasks}
                  </Link>
                  <Button onClick={() => setGoalEditor(g)}>{a.editGoal}</Button>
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
  );
}
