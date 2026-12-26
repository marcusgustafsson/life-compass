import { createHash } from 'node:crypto';
import type pg from 'pg';
import {
  agreementSnapshot,
  agreementRecord,
  type Confirmation,
} from '@kompass/contracts/weekly-agreements';
import { weekDate, weekRange } from '@kompass/contracts/weekly';
import { withActor } from './groups';
import { readWeeklyPlan } from './weekly';
import { readCalendarProjection } from './calendar';
import { readShoppingItems, linkedTask } from './shopping';

type Client = pg.PoolClient;
type Guide = {
  notesVersion: number;
  planId: string;
  step: string;
  version: number;
  notes: unknown;
};
const record = (row: pg.QueryResultRow) =>
  agreementRecord.parse({
    recordedAt: row.recorded_at.toISOString(),
    snapshot: row.snapshot,
  });

// Allow-list the agreed text and scheduling facts. Do not query check-ins, contributions or family memories.
async function prepare(c: Client, w: string, week: string, guide: Guide) {
  if (guide.step !== 'summary') throw new Error('PREVIEW_CHANGED');
  const plan = await readWeeklyPlan(c, w, week);
  if (!plan) throw new Error('NOT_FOUND');
  const schedule = await readCalendarProjection(
    c,
    w,
    { from: week, to: weekRange(week).toExclusive },
    new Date(),
  );
  const { items, dinners } = await readShoppingItems(c, w, week);
  const trip = await linkedTask(c, w, week);
  const events = schedule.events.filter((e) => !e.archived);
  const snapshot = agreementSnapshot.parse({
    schemaVersion: 1,
    week,
    notes: guide.notes ?? {},
    focus: plan.focus,
    recovery: plan.recovery,
    priorities: plan.priorities.map((p) => p.title),
    timeZone: schedule.timeZone,
    events: events.map((e) =>
      e.kind === 'all_day'
        ? {
            title: e.title,
            start: e.startDate,
            end: new Date(Date.parse(e.endDate) - 86400000)
              .toISOString()
              .slice(0, 10),
          }
        : {
            title: e.title,
            start: e.display.localStart + e.display.startOffset,
            end: e.display.localEnd + e.display.endOffset,
          },
    ),
    tasks: schedule.tasks.filter((t) => t.id !== trip?.id),
    dinners: schedule.days.map((day) => {
      const meal = dinners.find((m) => m.date === day.date);
      return meal
        ? {
            kind: meal.kind,
            title: meal.snapshot?.title ?? meal.title,
            servings: meal.servings,
          }
        : null;
    }),
    groceries: items,
    trip,
  });
  // Moving away and back changes the optimistic step version, not the content to confirm.
  const token = createHash('sha256')
    .update(
      JSON.stringify([
        guide.planId,
        guide.notesVersion,
        plan.version,
        snapshot,
        events.map((e) => [e.id, e.version]),
        schedule.tasks.map((t) => [t.id, t.version]),
        trip?.version,
        dinners.map((m) => m.revision),
        items.map((i) => i.revision),
      ]),
    )
    .digest('hex');
  return { token, version: guide.version, snapshot };
}

export function createAgreementStore(pool: pg.Pool) {
  function locked<T>(
    actor: string,
    w: string,
    week: string,
    run: (c: Client, guide: Guide | undefined) => Promise<T>,
  ) {
    weekDate.parse(week);
    return withActor(pool, actor, async (c) => {
      await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
      if (
        !(
          await c.query(
            "SELECT id FROM kompass.workspaces WHERE id=$1 AND kind='group'",
            [w],
          )
        ).rowCount
      )
        throw new Error('NOT_FOUND');
      const guide = (
        await c.query<Guide>(
          `SELECT g.plan_id AS "planId",g.step,g.notes,g.version,g.notes_version AS "notesVersion" FROM kompass.weekly_guides g JOIN kompass.weekly_plans p
 ON (g.workspace_id,g.plan_id)=(p.workspace_id,p.id) WHERE g.workspace_id=$1 AND p.week_start=$2`,
          [w, week],
        )
      ).rows[0];
      return run(c, guide);
    });
  }
  return {
    history: (actor: string, w: string, week: string) =>
      locked(actor, w, week, async (c, guide) => {
        if (!guide) return [];
        return (
          await c.query(
            'SELECT recorded_at,snapshot FROM kompass.weekly_agreements WHERE workspace_id=$1 AND plan_id=$2 ORDER BY recorded_at DESC,token',
            [w, guide.planId],
          )
        ).rows.map(record);
      }),
    preview: (actor: string, w: string, week: string) =>
      locked(actor, w, week, async (c, guide) => {
        if (!guide) throw new Error('NOT_FOUND');
        return prepare(c, w, week, guide);
      }),
    confirm: (actor: string, w: string, week: string, input: Confirmation) =>
      locked(actor, w, week, async (c, guide) => {
        if (!guide) throw new Error('NOT_FOUND');
        const key = [w, guide.planId, input.token];
        const previous = (
          await c.query(
            'SELECT recorded_at,snapshot FROM kompass.weekly_agreements WHERE workspace_id=$1 AND plan_id=$2 AND token=$3',
            key,
          )
        ).rows[0];
        if (previous) return record(previous);
        if (input.expectedVersion !== guide.version)
          throw new Error('PREVIEW_CHANGED');
        const current = await prepare(c, w, week, guide);
        if (input.token !== current.token) throw new Error('PREVIEW_CHANGED');
        const result = await c.query(
          'INSERT INTO kompass.weekly_agreements(workspace_id,plan_id,token,snapshot) VALUES($1,$2,$3,$4) RETURNING recorded_at,snapshot',
          [...key, JSON.stringify(current.snapshot)],
        );
        return record(result.rows[0]);
      }),
  };
}
