import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import {
  milestonesRead,
  milestoneSchema,
  status,
  type AnnualPlan,
  type Goal,
  type Milestone,
  type MilestoneInput,
} from '@kompass/contracts/annual';
import type { CompassItem } from '@kompass/contracts/planning';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation } from '../account/revalidation';
import { ReadError, SaveForm, styles } from './shared';
import { YearWheel } from './year-wheel';
import { a, mi } from './annual-messages';
const value = (d: FormData, k: string) => String(d.get(k) ?? '');
export function Milestones({
  plan,
  goals,
  areas,
  session,
  changed,
}: {
  plan: AnnualPlan;
  goals: Goal[];
  areas: CompassItem[];
  session: Session;
  changed: () => Promise<unknown>;
}) {
  const endpoint =
    '/api/workspaces/' +
    plan.workspaceId +
    '/plans/' +
    plan.year +
    '/milestones';
  const query = useQuery({
    queryKey: ['milestones', session.user!.id, plan.workspaceId, plan.year],
    queryFn: ({ signal }) => api(endpoint, milestonesRead, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const [editor, setEditor] = useState<Milestone | null>(),
    [month, setMonth] = useState(1),
    [showArchived, setShowArchived] = useState(false);
  const refresh = async () => {
    const result = await query.refetch();
    if (result.error) throw result.error;
    return result.data!;
  };
  const write = async (
    input: MilestoneInput,
    old?: Milestone,
    archived = old?.archived ?? false,
  ) => {
    await api(endpoint + (old ? '/' + old.id + '/edit' : ''), milestoneSchema, {
      method: 'POST',
      csrf: session.csrfToken,
      body: old ? { ...input, archived, expectedVersion: old.version } : input,
    });
    setEditor(undefined);
    await refresh();
    await changed();
  };
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  const { milestones, progress, quarters, asOf, assignees } = query.data;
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
      <section className={styles.page}>
        <h2>{mi.title}</h2>
        <p role="status" aria-label={mi.annualProgress}>
          {mi.progress(
            progress.completed,
            progress.eligible,
            progress.paused,
            progress.percent,
          )}
        </p>
        <p className={styles.meta}>
          {mi.asOf}: {asOf} · {plan.timeZone}
        </p>
        {editor === undefined ? (
          <Button onClick={() => setEditor(null)}>{mi.new}</Button>
        ) : (
          <section className={styles.card}>
            <SaveForm
              key={(editor?.id ?? 'new') + '-' + editor?.version}
              label={mi.save}
              reload={async () => {
                const fresh = await refresh();
                setEditor(
                  fresh.milestones.find((x) => x.id === editor?.id) ?? null,
                );
              }}
              secondary={
                <Button type="button" onClick={() => setEditor(undefined)}>
                  {a.cancel}
                </Button>
              }
              action={(d) =>
                write(
                  {
                    title: value(d, 'title'),
                    description: value(d, 'description'),
                    successDefinition: value(d, 'successDefinition'),
                    targetDate: value(d, 'targetDate'),
                    areaId: value(d, 'areaId') || null,
                    goalId: value(d, 'goalId') || null,
                    assigneeId: value(d, 'assigneeId') || null,
                    status: value(d, 'status') as Milestone['status'],
                  },
                  editor ?? undefined,
                )
              }
            >
              <Field
                label={mi.name}
                name="title"
                required
                maxLength={80}
                defaultValue={editor?.title ?? ''}
              />
              <Textarea
                label={a.description}
                name="description"
                maxLength={4000}
                defaultValue={editor?.description ?? ''}
              />
              <Textarea
                label={mi.success}
                name="successDefinition"
                maxLength={4000}
                defaultValue={editor?.successDefinition ?? ''}
              />
              <Field
                label={mi.date}
                name="targetDate"
                type="date"
                min={plan.year + '-01-01'}
                max={plan.year + '-12-31'}
                required
                defaultValue={editor?.targetDate ?? ''}
              />
              <Select
                label={mi.goal}
                name="goalId"
                defaultValue={editor?.goalId ?? ''}
              >
                <option value="">{mi.noGoal}</option>
                {goals
                  .filter((g) => !g.archived || g.id === editor?.goalId)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
              </Select>
              <Select
                label={a.area}
                name="areaId"
                defaultValue={editor?.areaId ?? ''}
              >
                <option value="">{a.noArea}</option>
                {areas
                  .filter(
                    (x) =>
                      x.kind === 'area' &&
                      (!x.archived || x.id === editor?.areaId),
                  )
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
              </Select>
              <Select
                label={mi.assignee}
                name="assigneeId"
                defaultValue={editor?.assigneeId ?? ''}
              >
                <option value="">{mi.shared}</option>
                {assignees.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
                {editor?.assigneeId &&
                  !assignees.some((x) => x.id === editor.assigneeId) && (
                    <option value={editor.assigneeId}>
                      {editor.assigneeName} · {mi.former}
                    </option>
                  )}
              </Select>
              <Select
                label={a.status}
                name="status"
                defaultValue={editor?.status ?? 'planned'}
              >
                {status.options.map((s) => (
                  <option key={s} value={s}>
                    {a.statuses[s]}
                  </option>
                ))}
              </Select>
            </SaveForm>
          </section>
        )}
        <div className={styles.cards}>
          {quarters.map((q) => (
            <section key={q.quarter} className={styles.card}>
              <h3>{a.quarter(q.quarter)}</h3>
              <p>{mi.progress(q.completed, q.eligible, q.paused, q.percent)}</p>
            </section>
          ))}
        </div>
        <YearWheel rows={milestones} month={month} select={setMonth} />
        <section
          aria-label={mi.monthHeading(mi.months[month - 1]!)}
          className={styles.card}
        >
          <h3>{mi.monthHeading(mi.months[month - 1]!)}</h3>
          {milestones
            .filter(
              (m) => !m.archived && Number(m.targetDate.slice(5, 7)) === month,
            )
            .map((m) => (
              <p key={m.id}>
                {m.targetDate} · {m.title} · {a.statuses[m.status]}
              </p>
            ))}
          {!milestones.some(
            (m) => !m.archived && Number(m.targetDate.slice(5, 7)) === month,
          ) && <p>{mi.empty}</p>}
        </section>
        <section aria-label={mi.timeline} className={styles.page}>
          <h3>{mi.timeline}</h3>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            {mi.showArchived}
          </label>
          {!milestones.length && <p>{mi.empty}</p>}
          {milestones
            .filter((m) => showArchived || !m.archived)
            .map((m) => (
              <article key={m.id} aria-label={m.title} className={styles.card}>
                <h4>{m.title}</h4>
                <p>
                  {m.targetDate} · {a.statuses[m.status]}
                  {m.overdue ? ' · ' + mi.overdue : ''}
                  {m.archived ? ' · ' + a.archived : ''}
                </p>
                <p className={styles.text}>{m.description}</p>
                <p className={styles.text}>{m.successDefinition}</p>
                <p>
                  {mi.assignee}: {m.assigneeName ?? mi.shared}
                </p>
                {m.completedAt && (
                  <p>
                    {mi.completed}:{' '}
                    {new Date(m.completedAt).toLocaleString('sv-SE', {
                      timeZone: plan.timeZone,
                    })}
                  </p>
                )}
                <SaveForm
                  key={m.version}
                  label={m.archived ? mi.restore : mi.archive}
                  reload={async () => {
                    await refresh();
                  }}
                  action={() => write(m, m, !m.archived)}
                  secondary={
                    <Button type="button" onClick={() => setEditor(m)}>
                      {mi.edit}
                    </Button>
                  }
                />
              </article>
            ))}
        </section>
      </section>
    </Revalidation>
  );
}
