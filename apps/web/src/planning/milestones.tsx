import { IdeaPicker } from '../direction/ideas';
import { useLocation } from 'react-router';
import { FamilyDates, inMonth } from '../family/year';
import { family } from '../family/messages';
import { useState } from 'react';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import {
  milestoneSchema,
  status,
  type AnnualPlan,
  type Goal,
  type Milestone,
  type MilestoneInput,
  type AnnualView,
} from '@kompass/contracts/annual';
import type { CompassItem } from '@kompass/contracts/planning';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { SaveForm, styles } from './shared';
import { YearWheel } from './year-wheel';
import { a, mi } from './annual-messages';
const value = (d: FormData, k: string) => String(d.get(k) ?? '');
export function Milestones({
  familyEvents,
  plan,
  goals,
  areas,
  session,
  data,
  refreshView,
}: {
  familyEvents: NonNullable<AnnualView['familyEvents']>;
  plan: AnnualPlan;
  goals: Goal[];
  areas: CompassItem[];
  session: Session;
  data: NonNullable<AnnualView['milestoneData']>;
  refreshView: () => Promise<AnnualView>;
}) {
  const selectedMonth = useLocation().state?.familyMonth;
  const endpoint =
    '/api/workspaces/' +
    plan.workspaceId +
    '/plans/' +
    plan.year +
    '/milestones';
  const [editing, setEditing] = useState<{ value: Milestone | null }>(),
    [month, setMonth] = useState<number>(() =>
      Number.isInteger(selectedMonth) &&
      selectedMonth >= 1 &&
      selectedMonth <= 12
        ? selectedMonth
        : 1,
    ),
    [showArchived, setShowArchived] = useState(false);
  const editor = editing?.value;
  const [title, setTitle] = useState(''),
    [goalId, setGoalId] = useState('');
  const setEditor = (value: Milestone | null | undefined) => {
    setTitle(value?.title ?? '');
    setGoalId(value?.goalId ?? '');
    setEditing(value === undefined ? undefined : { value });
  };
  const refresh = async () => (await refreshView()).milestoneData!;
  const write = async (
    input: MilestoneInput,
    old?: Milestone,
    archived = old?.archived ?? false,
    submitted?: { value: Milestone | null },
  ) => {
    await api(endpoint + (old ? '/' + old.id + '/edit' : ''), milestoneSchema, {
      method: 'POST',
      csrf: session.csrfToken,
      body: old ? { ...input, archived, expectedVersion: old.version } : input,
    });
    if (submitted)
      setEditing((current) => (current === submitted ? undefined : current));
    await refresh();
  };
  const { milestones, progress, quarters, asOf, assignees } = data;
  return (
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
                editor?.archived ?? false,
                editing,
              )
            }
          >
            {!editor && !title && !goalId && (
              <IdeaPicker
                scope={{ actor: session.user!.id, workspace: plan.workspaceId }}
                milestone
                pick={(entry) => {
                  setTitle(entry.text);
                  setGoalId(
                    entry.goalId &&
                      goals.some((g) => g.id === entry.goalId && !g.archived)
                      ? entry.goalId
                      : '',
                  );
                  return true;
                }}
              />
            )}
            <Field
              label={mi.name}
              name="title"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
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
      <YearWheel
        rows={milestones}
        month={month}
        select={setMonth}
        familyEvents={familyEvents}
        year={plan.year}
      />
      <FamilyDates
        id={plan.workspaceId}
        events={inMonth(familyEvents, plan.year, month)}
        title={family.month(mi.months[month - 1]!)}
      />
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
  );
}
