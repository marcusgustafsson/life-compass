import { describe, it, expect } from 'vitest';
import {
  initial,
  assign,
  distribution,
  visible,
  needsReview,
  applyChanges,
  type Answer,
  type Area,
} from './model';
describe('fictional household', () => {
  it('defaults to the same person, then delegates independently without mutating history', () => {
    const state = initial();
    const food = state.areas.find((a) => a.name === 'Matinköp')!;
    expect(food.roles).toEqual({ owner: 'alex', plan: 'alex', do: 'marcus' });
    expect(assign('marcus')).toEqual({
      owner: 'marcus',
      plan: 'marcus',
      do: 'marcus',
    });
    const changed = applyChanges(state.areas, [
      { ...food, roles: { ...food.roles, do: 'both' } },
    ]);
    expect(changed.find((a) => a.id === food.id)?.roles).toEqual({
      owner: 'alex',
      plan: 'alex',
      do: 'both',
    });
    expect(food.roles.do).toBe('marcus');
    expect(state.past).toHaveLength(3);
    expect(new Set(state.areas.map((a) => a.id)).size).toBeGreaterThanOrEqual(
      38,
    );
    expect(
      state.areas.find((a) => a.name === 'Barnens vinterkläder')?.roles.plan,
    ).toBe('both');
  });
  it('counts active dimensions independently and keeps shared, rotating, unknown and absent estimates distinct', () => {
    const area = (
      id: string,
      who: Area['roles']['do'],
      minutes: number | null,
    ): Area => ({
      id,
      name: id,
      category: 0,
      roles: { ...assign('alex'), do: who },
      minutes,
    });
    const rows = [
      area('a', 'alex', 50),
      area('b', 'both', 20),
      area('c', 'later', null),
      area('d', 'rotate', 30),
      area('e', 'skip', 100),
    ];
    expect(distribution(rows, 'owner').total).toBe(5);
    const d = distribution(rows, 'do');
    expect(d.total).toBe(4);
    expect(d.groups.map((g) => [g.who, g.value])).toEqual([
      ['alex', 1],
      ['both', 1],
      ['rotate', 1],
      ['later', 1],
    ]);
    const t = distribution(rows, 'time');
    expect(t.total).toBe(100);
    expect(t.missing.map((a) => a.id)).toEqual(['c']);
    expect(
      t.groups.find((g) => g.who === 'both')?.rows.map((a) => a.id),
    ).toEqual(['b']);
  });
  it('recomputes the shared projection and suggestions from just the published fields', () => {
    const answer: Answer = {
      values: { mental: 5, total: 2, note: 'private' },
      shared: ['total'],
    };
    expect(visible(answer)).toEqual({ total: 2 });
    expect(needsReview(visible(answer))).toBe(false);
    expect(needsReview(visible({ ...answer, shared: ['mental'] }))).toBe(true);
    expect(visible({ ...answer, shared: [] })).toEqual({});
    expect(visible(undefined)).toEqual({});
  });
});
