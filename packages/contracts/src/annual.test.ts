import { it, expect } from 'vitest';
import { returnPath } from './accounts';
import { decimal, goalInput } from './annual';
it('allows bounded annual deep links only', () => {
  const p = '/workspaces/00000000-0000-4000-8000-000000000001/year/';
  for (const year of ['1900', '2027', '2200'])
    expect(returnPath.safeParse(p + year).success).toBe(true);
  for (const year of ['1899', '2201', '2027?x=1', '2027/evil', '02027'])
    expect(returnPath.safeParse(p + year).success).toBe(false);
});
it('bounds exact decimal input and rejects numeric fields on a qualitative goal', () => {
  for (const v of ['1000000000000.001', '-1.25', '0'])
    expect(decimal.safeParse(v).success).toBe(true);
  for (const v of ['10000000000000', '1e2', '1,2', '1.0001', 'NaN'])
    expect(decimal.safeParse(v).success).toBe(false);
  expect(
    goalInput.safeParse({
      type: 'qualitative',
      title: 'Vila',
      description: '',
      motivation: '',
      progressNote: '',
      areaId: null,
      status: 'planned',
      baseline: null,
      current: '1',
      target: null,
      unit: '',
    }).success,
  ).toBe(false);
});
