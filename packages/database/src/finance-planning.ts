import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import { moneyInput } from '@kompass/contracts/finance';
import {
  savingsInput,
  savingsUpdate,
  savingsDTO,
  expenseInput,
  expenseUpdate,
  expenseDTO,
  planningQuery,
  planningView,
  savingsArchivedView,
  expensesArchivedView,
} from '@kompass/contracts/finance-planning';
import { withActor } from './groups';
import { readFinanceContext } from './finance';
import { projectFinancePlanning } from './finance-planning-projection';
const common =
  'id,workspace_id AS "workspaceId",title,note,currency,amount::text AS amount,archived,version,created_at AS "createdAt"';
const definitions = {
  savings: {
    table: 'savings_plans',
    columns:
      common + ',start_month AS "startMonth",end_month AS "endMonth",paused',
    input: savingsInput,
    update: savingsUpdate,
    dto: savingsDTO,
    archive: savingsArchivedView,
    fields: ['start_month', 'end_month'],
    status: 'paused',
  },
  expenses: {
    table: 'planned_expenses',
    columns: common + ',due_date::text AS date,completed',
    input: expenseInput,
    update: expenseUpdate,
    dto: expenseDTO,
    archive: expensesArchivedView,
    fields: ['due_date'],
    status: 'completed',
  },
};
// Table/column identifiers come only from the fixed definitions above.
function collection<K extends keyof typeof definitions>(kind: K) {
  const d = definitions[kind];
  const dto = (row: Record<string, unknown>) =>
    d.dto.parse({
      ...row,
      amount: moneyInput.parse(row.amount),
      createdAt: (row.createdAt as Date).toISOString(),
    });
  const one = async (c: pg.PoolClient, w: string, id: string) => {
    const row = (
      await c.query(
        `SELECT ${d.columns} FROM kompass.${d.table} WHERE workspace_id=$1 AND id=$2`,
        [w, id],
      )
    ).rows[0];
    if (!row) throw new Error('NOT_FOUND');
    return dto(row);
  };
  const active = async (c: pg.PoolClient, w: string) => {
    const rows = (
      await c.query(
        `SELECT ${d.columns} FROM kompass.${d.table} WHERE workspace_id=$1 AND NOT archived ORDER BY created_at DESC,id DESC LIMIT 101`,
        [w],
      )
    ).rows;
    if (rows.length > 100) throw new Error('RANGE_TOO_LARGE');
    return rows.map(dto);
  };
  // Narrow the discriminated contract once, then use its validated field names.
  const extraValues = (input: Record<string, unknown>) =>
    kind === 'savings' ? [input.startMonth, input.endMonth] : [input.date];
  return {
    active,
    async archived(c: pg.PoolClient, w: string, before?: string) {
      if (before) await one(c, w, before);
      const rows = (
        await c.query(
          `SELECT ${d.columns} FROM kompass.${d.table} WHERE workspace_id=$1 AND archived AND ($2::uuid IS NULL OR (created_at,id)<(SELECT created_at,id FROM kompass.${d.table} WHERE workspace_id=$1 AND id=$2)) ORDER BY created_at DESC,id DESC LIMIT 51`,
          [w, before ?? null],
        )
      ).rows;
      return d.archive.parse({
        items: rows.slice(0, 50).map(dto),
        nextCursor: rows.length > 50 ? rows[49].id : null,
      });
    },
    async create(c: pg.PoolClient, w: string, values: unknown) {
      const input = d.input.parse(values);
      const old = (
        await c.query(
          `SELECT initial_payload FROM kompass.${d.table} WHERE workspace_id=$1 AND id=$2`,
          [w, input.id],
        )
      ).rows[0];
      if (old) {
        if (!isDeepStrictEqual(old.initial_payload, input))
          throw new Error('CONFLICT');
        return one(c, w, input.id);
      }
      if ((await active(c, w)).length >= 100)
        throw new Error('RANGE_TOO_LARGE');
      const fields = [
        'id',
        'workspace_id',
        'title',
        'note',
        'currency',
        'amount',
        'initial_payload',
        ...d.fields,
      ];
      await c.query(
        `INSERT INTO kompass.${d.table}(${fields.join(',')}) VALUES(${fields.map((_, i) => '$' + (i + 1)).join(',')})`,
        [
          input.id,
          w,
          input.title,
          input.note,
          input.currency,
          input.amount,
          JSON.stringify(input),
          ...extraValues(input),
        ],
      );
      return one(c, w, input.id);
    },
    async update(c: pg.PoolClient, w: string, id: string, values: unknown) {
      const input = d.update.parse(values);
      if (input.id !== id) throw new Error('INVALID_INPUT');
      const old = await one(c, w, id);
      if (old.currency !== input.currency) throw new Error('INVALID_INPUT');
      if (old.version !== input.expectedVersion) throw new Error('CONFLICT');
      if (old.archived && !input.archived && (await active(c, w)).length >= 100)
        throw new Error('RANGE_TOO_LARGE');
      const fields = [
        'title',
        'note',
        'amount',
        'archived',
        ...d.fields,
        d.status,
      ];
      await c.query(
        `UPDATE kompass.${d.table} SET ${fields.map((f, i) => f + '=$' + (i + 3)).join(',')},version=version+1 WHERE workspace_id=$1 AND id=$2`,
        [
          w,
          id,
          input.title,
          input.note,
          input.amount,
          input.archived,
          ...extraValues(input),
          'paused' in input ? input.paused : input.completed,
        ],
      );
      return one(c, w, id);
    },
  };
}
export function createFinancePlanningStore(pool: pg.Pool) {
  const savings = collection('savings'),
    expenses = collection('expenses');
  const scoped = async <T>(
    actor: string,
    w: string,
    action: (c: pg.PoolClient) => Promise<T>,
  ) => {
    try {
      return await withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        return action(c);
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw new Error('CONFLICT', { cause: error });
      throw error;
    }
  };
  return {
    read: (actor: string, w: string, month?: string) =>
      scoped(actor, w, async (c) => {
        const context = await readFinanceContext(c, w),
          selected =
            planningQuery.parse({ month }).month ?? context.asOf.slice(0, 7);
        const plans = (await savings.active(c, w)).map((r) =>
            savingsDTO.parse(r),
          ),
          costs = (await expenses.active(c, w)).map((r) => expenseDTO.parse(r));
        return planningView.parse({
          context: {
            today: context.asOf,
            timeZone: context.timeZone,
            month: selected,
          },
          savings: plans,
          expenses: costs,
          totals: projectFinancePlanning(context.asOf, selected, plans, costs),
        });
      }),
    archivedSavings: (actor: string, w: string, before?: string) =>
      scoped(actor, w, (c) => savings.archived(c, w, before)),
    archivedExpenses: (actor: string, w: string, before?: string) =>
      scoped(actor, w, (c) => expenses.archived(c, w, before)),
    createSavings: (actor: string, w: string, input: unknown) =>
      scoped(actor, w, (c) => savings.create(c, w, input)),
    createExpense: (actor: string, w: string, input: unknown) =>
      scoped(actor, w, (c) => expenses.create(c, w, input)),
    updateSavings: (actor: string, w: string, id: string, input: unknown) =>
      scoped(actor, w, (c) => savings.update(c, w, id, input)),
    updateExpense: (actor: string, w: string, id: string, input: unknown) =>
      scoped(actor, w, (c) => expenses.update(c, w, id, input)),
  };
}
