import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import {
  accountInput,
  accountUpdate,
  accountDTO,
  financeContext,
  balanceView,
  archivedView,
  moneyInput,
  type AccountInput,
  type AccountUpdate,
} from '@kompass/contracts/finance';
import { withActor } from './groups';
import { readGoals } from './annual';
import { calendarDisplay } from './calendar-time';
import { sumBalances } from './finance-money';
const columns =
  'id,workspace_id AS "workspaceId",kind,title,note,currency,amount::text AS amount,archived,version,created_at AS "createdAt"';
const dto = (row: Record<string, unknown>) =>
  accountDTO.parse({
    ...row,
    amount: moneyInput.parse(row.amount),
    createdAt: (row.createdAt as Date).toISOString(),
  });
async function readOne(c: pg.PoolClient, w: string, id: string) {
  const row = (
    await c.query(
      `SELECT ${columns} FROM kompass.finance_accounts WHERE workspace_id=$1 AND id=$2`,
      [w, id],
    )
  ).rows[0];
  if (!row) throw new Error('NOT_FOUND');
  return dto(row);
}
export async function readActiveAccounts(c: pg.PoolClient, w: string) {
  const rows = (
    await c.query(
      `SELECT ${columns} FROM kompass.finance_accounts WHERE workspace_id=$1 AND NOT archived ORDER BY created_at DESC,id DESC LIMIT 101`,
      [w],
    )
  ).rows;
  if (rows.length > 100) throw new Error('RANGE_TOO_LARGE');
  return rows.map(dto);
}
export async function readFinanceContext(c: pg.PoolClient, w: string) {
  const row = (
    await c.query(
      'SELECT time_zone,clock_timestamp() AS now FROM kompass.workspaces WHERE id=$1',
      [w],
    )
  ).rows[0];
  if (!row) throw new Error('NOT_FOUND');
  const now = (row.now as Date).toISOString();
  return financeContext.parse({
    timeZone: row.time_zone,
    asOf: calendarDisplay(now, now, row.time_zone).localStart.slice(0, 10),
  });
}
export function createFinanceStore(pool: pg.Pool) {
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
    context: (actor: string, w: string) =>
      scoped(actor, w, (c) => readFinanceContext(c, w)),
    read: (actor: string, w: string) =>
      scoped(actor, w, async (c) => {
        const accounts = await readActiveAccounts(c, w);
        return balanceView.parse({
          accounts,
          totals: sumBalances(accounts),
          financialGoals: (await readGoals(c, w)).filter(
            (g) => g.type === 'financial',
          ),
        });
      }),
    archived: (actor: string, w: string, before?: string) =>
      scoped(actor, w, async (c) => {
        if (before) await readOne(c, w, before);
        const rows = (
          await c.query(
            `SELECT ${columns} FROM kompass.finance_accounts WHERE workspace_id=$1 AND archived AND ($2::uuid IS NULL OR (created_at,id)<(SELECT created_at,id FROM kompass.finance_accounts WHERE workspace_id=$1 AND id=$2)) ORDER BY created_at DESC,id DESC LIMIT 51`,
            [w, before ?? null],
          )
        ).rows;
        return archivedView.parse({
          items: rows.slice(0, 50).map(dto),
          nextCursor: rows.length > 50 ? rows[49].id : null,
        });
      }),
    async create(actor: string, w: string, values: AccountInput) {
      const input = accountInput.parse(values);
      try {
        return await scoped(actor, w, async (c) => {
          const old = (
            await c.query(
              'SELECT initial_payload FROM kompass.finance_accounts WHERE workspace_id=$1 AND id=$2',
              [w, input.id],
            )
          ).rows[0];
          if (old) {
            if (!isDeepStrictEqual(old.initial_payload, input))
              throw new Error('CONFLICT');
            return readOne(c, w, input.id);
          }
          if ((await readActiveAccounts(c, w)).length >= 100)
            throw new Error('RANGE_TOO_LARGE');
          await c.query(
            'INSERT INTO kompass.finance_accounts(id,workspace_id,kind,title,note,currency,amount,initial_payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
            [
              input.id,
              w,
              input.kind,
              input.title,
              input.note,
              input.currency,
              input.amount,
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
    update: (actor: string, w: string, id: string, values: AccountUpdate) =>
      scoped(actor, w, async (c) => {
        const input = accountUpdate.parse(values);
        if (input.id !== id) throw new Error('INVALID_INPUT');
        const old = await readOne(c, w, id);
        if (old.currency !== input.currency) throw new Error('INVALID_INPUT');
        if (old.version !== input.expectedVersion) throw new Error('CONFLICT');
        if (
          old.archived &&
          !input.archived &&
          (await readActiveAccounts(c, w)).length >= 100
        )
          throw new Error('RANGE_TOO_LARGE');
        await c.query(
          'UPDATE kompass.finance_accounts SET kind=$3,title=$4,note=$5,amount=$6,archived=$7,version=version+1 WHERE workspace_id=$1 AND id=$2',
          [
            w,
            id,
            input.kind,
            input.title,
            input.note,
            input.amount,
            input.archived,
          ],
        );
        return readOne(c, w, id);
      }),
  };
}
