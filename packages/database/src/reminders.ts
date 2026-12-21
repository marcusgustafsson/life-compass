import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import {
  deliverySchema,
  inboxSchema,
  reminderInput,
  reminderUpdate,
  preferenceInput,
  reminderSchema,
  reminderView,
  reminderContext,
  reminderPreference,
  reminderLimit,
  type ReminderInput,
  type ReminderUpdate,
} from '@kompass/contracts/reminders';
import { withActor } from './groups';
import { calendarDisplay } from './calendar-time';
import { resolveReminderTime } from './reminder-time';

const columns = `id,workspace_id AS "workspaceId",user_id AS "userId",title,to_char(local_start,'YYYY-MM-DD"T"HH24:MI') AS "localStart",time_zone AS "timeZone",disambiguation,due_at AS "dueAt",source_offset AS "sourceOffset",week_start::text AS "weekStart",state,attempts,next_attempt_at AS "nextAttemptAt",version,created_at AS "createdAt"`;
function dto(row: Record<string, unknown>) {
  return reminderSchema.parse({
    ...row,
    dueAt: (row.dueAt as Date).toISOString(),
    nextAttemptAt: (row.nextAttemptAt as Date | null)?.toISOString() ?? null,
    createdAt: (row.createdAt as Date).toISOString(),
  });
}
async function readOne(c: pg.PoolClient, w: string, id: string) {
  const row = (
    await c.query(
      `SELECT ${columns} FROM kompass.reminders WHERE workspace_id=$1 AND id=$2 AND user_id=kompass.actor_id()`,
      [w, id],
    )
  ).rows[0];
  if (!row) throw new Error('NOT_FOUND');
  return dto(row);
}
async function preference(c: pg.PoolClient, w: string) {
  return reminderPreference.parse(
    (
      await c.query(
        'SELECT enabled,version FROM kompass.reminder_preferences WHERE workspace_id=$1 AND user_id=kompass.actor_id()',
        [w],
      )
    ).rows[0] ?? { enabled: false, version: 0 },
  );
}
async function clock(c: pg.PoolClient) {
  return (await c.query('SELECT clock_timestamp() AS now')).rows[0].now as Date;
}
export function createReminderStore(pool: pg.Pool) {
  function scoped<T>(
    actor: string,
    w: string,
    action: (c: pg.PoolClient) => Promise<T>,
  ) {
    return withActor(pool, actor, async (c) => {
      await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
      return action(c);
    });
  }
  const deliveryColumns = `id,workspace_id AS "workspaceId",user_id AS "userId",reminder_id AS "reminderId",title,due_at AS "dueAt",to_char(local_start,'YYYY-MM-DD"T"HH24:MI') AS "localStart",time_zone AS "timeZone",source_offset AS "sourceOffset",week_start::text AS "weekStart",delivered_at AS "deliveredAt",dismissed`;
  const deliveryDto = (row: Record<string, unknown>) =>
    deliverySchema.parse({
      ...row,
      dueAt: (row.dueAt as Date).toISOString(),
      deliveredAt: (row.deliveredAt as Date).toISOString(),
    });
  return {
    inbox(actor: string, w: string, before?: string, includeDismissed = false) {
      return scoped(actor, w, async (c) => {
        if (
          before &&
          !(
            await c.query(
              'SELECT id FROM kompass.reminder_deliveries WHERE workspace_id=$1 AND user_id=kompass.actor_id() AND id=$2',
              [w, before],
            )
          ).rowCount
        )
          throw new Error('NOT_FOUND');
        const rows = (
          await c.query(
            `SELECT ${deliveryColumns} FROM kompass.reminder_deliveries WHERE workspace_id=$1 AND user_id=kompass.actor_id() AND ($3::boolean OR NOT dismissed) AND ($2::uuid IS NULL OR (delivered_at,id)<(SELECT delivered_at,id FROM kompass.reminder_deliveries WHERE workspace_id=$1 AND user_id=kompass.actor_id() AND id=$2)) ORDER BY delivered_at DESC,id DESC LIMIT 51`,
            [w, before ?? null, includeDismissed],
          )
        ).rows;
        return inboxSchema.parse({
          items: rows.slice(0, 50).map(deliveryDto),
          nextCursor: rows.length > 50 ? rows[49].id : null,
        });
      });
    },
    dismiss(actor: string, w: string, id: string) {
      return scoped(actor, w, async (c) => {
        const row = (
          await c.query(
            `UPDATE kompass.reminder_deliveries SET dismissed=true WHERE workspace_id=$1 AND user_id=kompass.actor_id() AND id=$2 RETURNING ${deliveryColumns}`,
            [w, id],
          )
        ).rows[0];
        if (!row) throw new Error('NOT_FOUND');
        return deliveryDto(row);
      });
    },
    retry(actor: string, w: string, id: string, expectedVersion: number) {
      return scoped(actor, w, async (c) => {
        await c.query('SELECT kompass.request_reminder_retry($1,$2,$3)', [
          w,
          id,
          expectedVersion,
        ]);
        return readOne(c, w, id);
      });
    },
    context(actor: string, w: string) {
      return scoped(actor, w, async (c) => {
        const zone = (
          await c.query(
            'SELECT time_zone FROM kompass.workspaces WHERE id=$1',
            [w],
          )
        ).rows[0].time_zone;
        const now = (await clock(c)).toISOString();
        return reminderContext.parse({
          timeZone: zone,
          now,
          localNow: calendarDisplay(now, now, zone).localStart,
        });
      });
    },
    read(actor: string, w: string) {
      return scoped(actor, w, async (c) => {
        const rows = (
          await c.query(
            `SELECT ${columns} FROM kompass.reminders WHERE workspace_id=$1 AND user_id=kompass.actor_id() AND state IN('pending','retry','failed') ORDER BY due_at,id LIMIT 101`,
            [w],
          )
        ).rows;
        if (rows.length > reminderLimit) throw new Error('RANGE_TOO_LARGE');
        return reminderView.parse({
          preference: await preference(c, w),
          reminders: rows.map(dto),
        });
      });
    },
    preferences(
      actor: string,
      w: string,
      values: { enabled: boolean; expectedVersion: number },
    ) {
      const input = preferenceInput.parse(values);
      return scoped(actor, w, async (c) => {
        const old = await preference(c, w);
        if (old.version !== input.expectedVersion) throw new Error('CONFLICT');
        const row = (
          await c.query(
            old.version
              ? 'UPDATE kompass.reminder_preferences SET enabled=$2,version=version+1 WHERE workspace_id=$1 AND user_id=kompass.actor_id() RETURNING enabled,version'
              : 'INSERT INTO kompass.reminder_preferences(workspace_id,enabled) VALUES($1,$2) RETURNING enabled,version',
            [w, input.enabled],
          )
        ).rows[0];
        return reminderPreference.parse(row);
      });
    },
    async create(actor: string, w: string, values: ReminderInput) {
      const input = reminderInput.parse(values);
      try {
        return await scoped(actor, w, async (c) => {
          const old = (
            await c.query(
              'SELECT initial_payload FROM kompass.reminders WHERE workspace_id=$1 AND id=$2 AND user_id=kompass.actor_id()',
              [w, input.id],
            )
          ).rows[0];
          if (old) {
            if (!isDeepStrictEqual(old.initial_payload, input))
              throw new Error('CONFLICT');
            return readOne(c, w, input.id);
          }
          if (!(await preference(c, w)).enabled) throw new Error('CONFLICT');
          const zone = (
            await c.query(
              'SELECT time_zone FROM kompass.workspaces WHERE id=$1',
              [w],
            )
          ).rows[0].time_zone;
          if (zone !== input.timeZone) throw new Error('CONFLICT');
          const resolved = resolveReminderTime(input, await clock(c));
          await c.query(
            'INSERT INTO kompass.reminders(id,workspace_id,title,local_start,time_zone,disambiguation,due_at,source_offset,week_start,initial_payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
            [
              input.id,
              w,
              input.title,
              input.localStart,
              input.timeZone,
              input.disambiguation,
              resolved.dueAt,
              resolved.sourceOffset,
              input.weekStart,
              JSON.stringify(input),
            ],
          );
          return readOne(c, w, input.id);
        });
      } catch (error) {
        if ((error as { code?: string }).code === '23505')
          throw new Error('CONFLICT', { cause: error });
        throw error;
      }
    },
    update(actor: string, w: string, id: string, values: ReminderUpdate) {
      const input = reminderUpdate.parse(values);
      if (id !== input.id) throw new Error('INVALID_INPUT');
      return scoped(actor, w, async (c) => {
        const old = await readOne(c, w, id);
        if (
          old.version !== input.expectedVersion ||
          !['pending', 'retry'].includes(old.state) ||
          old.timeZone !== input.timeZone
        )
          throw new Error('CONFLICT');
        const resolved = resolveReminderTime(input, await clock(c), old);
        await c.query(
          'UPDATE kompass.reminders SET title=$3,local_start=$4,time_zone=$5,disambiguation=$6,due_at=$7,source_offset=$8,week_start=$9,version=version+1 WHERE workspace_id=$1 AND id=$2 AND user_id=kompass.actor_id()',
          [
            w,
            id,
            input.title,
            input.localStart,
            input.timeZone,
            input.disambiguation,
            resolved.dueAt,
            resolved.sourceOffset,
            input.weekStart,
          ],
        );
        return readOne(c, w, id);
      });
    },
    cancel(actor: string, w: string, id: string, expectedVersion: number) {
      return scoped(actor, w, async (c) => {
        const old = await readOne(c, w, id);
        if (old.state === 'cancelled') return old;
        if (old.state === 'delivered' || old.version !== expectedVersion)
          throw new Error('CONFLICT');
        await c.query(
          "UPDATE kompass.reminders SET state='cancelled',version=version+1 WHERE workspace_id=$1 AND id=$2 AND user_id=kompass.actor_id()",
          [w, id],
        );
        return readOne(c, w, id);
      });
    },
  };
}
