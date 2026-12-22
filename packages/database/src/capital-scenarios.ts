import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import { moneyInput } from '@kompass/contracts/finance';
import {
  savedScenarioInput,
  savedScenarioUpdate,
  savedScenarioDTO,
  savedScenariosView,
  archivedScenariosView,
} from '@kompass/contracts/capital-scenarios';
import { withActor } from './groups';
const columns =
  'id,workspace_id AS "workspaceId",title,note,model_version AS "modelVersion",currency,start_amount::text AS start,monthly_amount::text AS monthly,years,rate_a AS "rateA",rate_b AS "rateB",inflation,archived,version,created_at AS "createdAt"';
function dto(row: Record<string, unknown>) {
  const { start, monthly, currency, years, rateA, rateB, inflation, ...rest } =
    row;
  return savedScenarioDTO.parse({
    ...rest,
    createdAt: (row.createdAt as Date).toISOString(),
    assumptions: {
      start: moneyInput.parse(start),
      monthly: moneyInput.parse(monthly),
      currency,
      years,
      rateA,
      rateB,
      inflation,
    },
  });
}
async function one(c: pg.PoolClient, w: string, id: string) {
  const row = (
    await c.query(
      `SELECT ${columns} FROM kompass.capital_scenarios WHERE workspace_id=$1 AND id=$2`,
      [w, id],
    )
  ).rows[0];
  if (!row) throw new Error('NOT_FOUND');
  return dto(row);
}
async function capacity(c: pg.PoolClient, w: string) {
  const { rows } = await c.query(
    'SELECT count(*)::int AS count FROM kompass.capital_scenarios WHERE workspace_id=$1 AND NOT archived',
    [w],
  );
  if (rows[0].count >= 100) throw new Error('RANGE_TOO_LARGE');
}
const values = (input: ReturnType<typeof savedScenarioInput.parse>) => [
  input.title,
  input.note,
  input.assumptions.currency,
  input.assumptions.start,
  input.assumptions.monthly,
  input.assumptions.years,
  input.assumptions.rateA,
  input.assumptions.rateB,
  input.assumptions.inflation,
];
export function createCapitalScenarioStore(pool: pg.Pool) {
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
    read: (actor: string, w: string) =>
      scoped(actor, w, async (c) =>
        savedScenariosView.parse({
          items: (
            await c.query(
              `SELECT ${columns} FROM kompass.capital_scenarios WHERE workspace_id=$1 AND NOT archived ORDER BY created_at DESC,id DESC LIMIT 101`,
              [w],
            )
          ).rows.map(dto),
        }),
      ),
    one: (actor: string, w: string, id: string) =>
      scoped(actor, w, (c) => one(c, w, id)),
    archived: (actor: string, w: string, before?: string) =>
      scoped(actor, w, async (c) => {
        if (before) await one(c, w, before);
        const rows = (
          await c.query(
            `SELECT ${columns} FROM kompass.capital_scenarios WHERE workspace_id=$1 AND archived AND ($2::uuid IS NULL OR (created_at,id)<(SELECT created_at,id FROM kompass.capital_scenarios WHERE workspace_id=$1 AND id=$2)) ORDER BY created_at DESC,id DESC LIMIT 51`,
            [w, before ?? null],
          )
        ).rows;
        return archivedScenariosView.parse({
          items: rows.slice(0, 50).map(dto),
          nextCursor: rows.length > 50 ? rows[49].id : null,
        });
      }),
    create: (actor: string, w: string, body: unknown) =>
      scoped(actor, w, async (c) => {
        const input = savedScenarioInput.parse(body);
        const old = (
          await c.query(
            'SELECT initial_payload FROM kompass.capital_scenarios WHERE workspace_id=$1 AND id=$2',
            [w, input.id],
          )
        ).rows[0];
        if (old) {
          if (!isDeepStrictEqual(old.initial_payload, input))
            throw new Error('CONFLICT');
          return one(c, w, input.id);
        }
        await capacity(c, w);
        await c.query(
          'INSERT INTO kompass.capital_scenarios(id,workspace_id,title,note,currency,start_amount,monthly_amount,years,rate_a,rate_b,inflation,initial_payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
          [input.id, w, ...values(input), JSON.stringify(input)],
        );
        return one(c, w, input.id);
      }),
    update: (actor: string, w: string, id: string, body: unknown) =>
      scoped(actor, w, async (c) => {
        const input = savedScenarioUpdate.parse(body);
        if (input.id !== id) throw new Error('INVALID_INPUT');
        const old = await one(c, w, id);
        if (old.version !== input.expectedVersion) throw new Error('CONFLICT');
        if (old.archived && !input.archived) await capacity(c, w);
        await c.query(
          'UPDATE kompass.capital_scenarios SET title=$3,note=$4,currency=$5,start_amount=$6,monthly_amount=$7,years=$8,rate_a=$9,rate_b=$10,inflation=$11,archived=$12,version=version+1 WHERE workspace_id=$1 AND id=$2',
          [w, id, ...values(input), input.archived],
        );
        return one(c, w, id);
      }),
  };
}
