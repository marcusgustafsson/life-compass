import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import {
  snapshotInput,
  snapshotCreate,
  snapshotPreview,
  snapshotDTO,
  snapshotList,
  type SnapshotInput,
  type SnapshotCreate,
} from '@kompass/contracts/finance';
import { withActor } from './groups';
import { readActiveAccounts, readFinanceContext } from './finance';
import { sumBalances } from './finance-money';
const columns =
  'id,workspace_id AS "workspaceId",as_of::text AS "asOf",recorded_at AS "recordedAt",revision,author_id AS "authorId",recorded_name AS "authorName",schema_version AS "schemaVersion",snapshot';
async function readOne(c: pg.PoolClient, w: string, id: string) {
  const row = (
    await c.query(
      `SELECT ${columns} FROM kompass.finance_snapshots WHERE workspace_id=$1 AND id=$2`,
      [w, id],
    )
  ).rows[0];
  if (!row) throw new Error('NOT_FOUND');
  return snapshotDTO.parse({
    ...row,
    recordedAt: row.recordedAt.toISOString(),
  });
}
async function prepare(
  c: pg.PoolClient,
  actor: string,
  w: string,
  values: SnapshotInput,
) {
  const input = snapshotInput.parse(values),
    context = await readFinanceContext(c, w);
  if (input.asOf > context.asOf) throw new Error('INVALID_INPUT');
  const accounts = await readActiveAccounts(c, w);
  const authorName = (
    await c.query('SELECT display_name FROM kompass.users WHERE id=$1', [actor])
  ).rows[0].display_name as string;
  const expectedContext = JSON.stringify({
    ...context,
    authorName,
    accounts: accounts
      .map(({ id, version }) => ({ id, version }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });
  return {
    authorName,
    ...snapshotPreview.parse({
      expectedContext,
      snapshot: {
        ...input,
        timeZone: context.timeZone,
        accounts,
        totals: sumBalances(accounts),
      },
    }),
  };
}
export function createFinanceSnapshotStore(pool: pg.Pool) {
  const scoped = <T>(
    actor: string,
    w: string,
    action: (c: pg.PoolClient) => Promise<T>,
  ) =>
    withActor(pool, actor, async (c) => {
      await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
      return action(c);
    });
  return {
    preview: (actor: string, w: string, input: SnapshotInput) =>
      scoped(actor, w, async (c) =>
        snapshotPreview.parse(await prepare(c, actor, w, input)),
      ),
    detail: (actor: string, w: string, id: string) =>
      scoped(actor, w, (c) => readOne(c, w, id)),
    list: (actor: string, w: string, before?: string) =>
      scoped(actor, w, async (c) => {
        if (
          before &&
          !(
            await c.query(
              'SELECT id FROM kompass.finance_snapshots WHERE workspace_id=$1 AND id=$2',
              [w, before],
            )
          ).rowCount
        )
          throw new Error('NOT_FOUND');
        const rows = (
          await c.query(
            `SELECT id,workspace_id AS "workspaceId",as_of::text AS "asOf",recorded_at AS "recordedAt",revision,recorded_name AS "authorName",snapshot->'totals' AS totals FROM kompass.finance_snapshots WHERE workspace_id=$1 AND ($2::uuid IS NULL OR (recorded_at,id)<(SELECT recorded_at,id FROM kompass.finance_snapshots WHERE workspace_id=$1 AND id=$2)) ORDER BY recorded_at DESC,id DESC LIMIT 51`,
            [w, before ?? null],
          )
        ).rows;
        return snapshotList.parse({
          items: rows.slice(0, 50).map((row) => ({
            ...row,
            recordedAt: row.recordedAt.toISOString(),
          })),
          nextCursor: rows.length > 50 ? rows[49].id : null,
        });
      }),
    capture: (actor: string, w: string, values: SnapshotCreate) =>
      scoped(actor, w, async (c) => {
        const input = snapshotCreate.parse(values),
          payload = { ...input, actor };
        const previous = (
          await c.query(
            'SELECT snapshot_id,payload FROM kompass.finance_snapshot_requests WHERE workspace_id=$1 AND request_id=$2',
            [w, input.requestId],
          )
        ).rows[0];
        if (previous) {
          if (!isDeepStrictEqual(previous.payload, payload))
            throw new Error('CONFLICT');
          return readOne(c, w, previous.snapshot_id);
        }
        const prepared = await prepare(c, actor, w, {
          asOf: input.asOf,
          note: input.note,
        });
        if (prepared.expectedContext !== input.expectedContext)
          throw new Error('PREVIEW_CHANGED');
        const revision = (
          await c.query(
            'SELECT coalesce(max(revision),0)+1 AS next FROM kompass.finance_snapshots WHERE workspace_id=$1 AND as_of=$2',
            [w, input.asOf],
          )
        ).rows[0].next;
        const row = (
          await c.query(
            'INSERT INTO kompass.finance_snapshots(workspace_id,as_of,revision,schema_version,recorded_name,snapshot) VALUES($1,$2,$3,1,$4,$5) RETURNING id',
            [
              w,
              input.asOf,
              revision,
              prepared.authorName,
              JSON.stringify(prepared.snapshot),
            ],
          )
        ).rows[0];
        await c.query(
          'INSERT INTO kompass.finance_snapshot_requests(workspace_id,request_id,snapshot_id,payload) VALUES($1,$2,$3,$4)',
          [w, input.requestId, row.id, JSON.stringify(payload)],
        );
        return readOne(c, w, row.id);
      }),
  };
}
