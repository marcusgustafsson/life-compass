import { it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  weekDate,
  weekRange,
  normalizeWeek,
  weeklyGuideCommand,
  weeklyPlanInput,
  weeklyPlanSchema,
} from './weekly';

it('uses Monday dates across calendar years and leap months', () => {
  expect(normalizeWeek('2027-01-03')).toBe('2026-12-28');
  expect(weekRange('2026-12-28')).toEqual({
    from: '2026-12-28',
    toExclusive: '2027-01-04',
    lastDate: '2027-01-03',
  });
  expect(normalizeWeek('2028-02-29')).toBe('2028-02-28');
  expect(weekRange('2028-02-28')).toEqual({
    from: '2028-02-28',
    toExclusive: '2028-03-06',
    lastDate: '2028-03-05',
  });
  expect(weekRange('1900-01-01').lastDate).toBe('1900-01-07');
});

it('rejects invalid dates, non-Mondays and partial unsupported weeks', () => {
  for (const date of [
    '2027-01-03',
    '2027-02-30',
    '1899-12-25',
    '2200-12-29',
    '2201-01-05',
  ])
    expect(weekDate.safeParse(date).success, date).toBe(false);
  expect(() => normalizeWeek('2200-12-31')).toThrow();
  expect(() => normalizeWeek('2100-02-29')).toThrow();
  expect(() => weekRange('2027-01-01')).toThrow();
  expect(weekRange('2200-12-22').lastDate).toBe('2200-12-28');
});

const priority = () => ({
  id: randomUUID(),
  title: 'En lugn stund',
  why: 'Återhämtning',
  areaId: null,
  roleId: null,
  valueId: null,
  goalId: null,
});
const plan = {
  expectedVersion: 0,
  reflection: '',
  focus: '',
  recovery: '',
  priorities: [],
};
it('accepts an empty week or seven independently identified priorities', () => {
  expect(weeklyPlanInput.parse(plan)).toEqual(plan);
  const priorities = Array.from({ length: 7 }, priority);
  expect(weeklyPlanInput.parse({ ...plan, priorities }).priorities).toEqual(
    priorities,
  );
  const p = priority();
  for (const change of [
    { priorities: [...priorities, priority()] },
    { priorities: [p, p] },
    { priorities: [p, { ...p, id: p.id.toUpperCase() }] },
    { priorities: [{ ...p, title: ' ' }] },
    { priorities: [{ ...p, areaId: 'foreign-looking-but-invalid' }] },
    { priorities: [{ ...p, why: 'x'.repeat(4001) }] },
    { recovery: 'x'.repeat(4001) },
    { expectedVersion: -1 },
  ])
    expect(weeklyPlanInput.safeParse({ ...plan, ...change }).success).toBe(
      false,
    );
});

it('reads a persisted week with explicitly resolved link labels', () => {
  const { reflection, focus, recovery } = plan;
  const linked = {
    ...priority(),
    areaId: randomUUID(),
    areaTitle: 'Hälsa',
    roleTitle: null,
    valueTitle: null,
    goalTitle: null,
  };
  const saved = {
    reflection,
    focus,
    recovery,
    id: randomUUID(),
    workspaceId: randomUUID(),
    weekStart: '2026-12-28',
    version: 1,
    priorities: [linked],
  };
  expect(weeklyPlanSchema.parse(saved)).toEqual(saved);
});

it('allows only valid weekly return paths after sign-in', async () => {
  const { returnPath } = await import('./accounts');
  const root = '/workspaces/00000000-0000-4000-8000-000000000001/week';
  expect(returnPath.safeParse(root).success).toBe(true);
  expect(returnPath.safeParse(root + '/2026-12-28').success).toBe(true);
  for (const suffix of [
    '/2027-01-01',
    '/2200-12-29',
    '/2027-02-30',
    '?redirect=https://example.test',
    '/2026-12-28/extra',
  ])
    expect(returnPath.safeParse(root + suffix).success).toBe(false);
});

it('accepts only known guide steps, a reviewed version and check-in for a new guide', () => {
  const start = { step: 'checkin', expectedVersion: 0 };
  expect(weeklyGuideCommand.safeParse(start).success).toBe(true);
  for (const step of [
    'checkin',
    'calendar',
    'priorities',
    'responsibilities',
  ]) {
    expect(
      weeklyGuideCommand.safeParse({ step, expectedVersion: 3 }).success,
    ).toBe(true);
  }
  for (const body of [
    { ...start, step: 'calendar' },
    { ...start, step: 'unknown' },
    { ...start, expectedVersion: -1 },
    { ...start, expectedVersion: 2_147_483_648 },
    { ...start, expectedVersion: 1.5 },
    { ...start, body: 'private' },
    { ...start, planId: randomUUID() },
  ])
    expect(weeklyGuideCommand.safeParse(body).success).toBe(false);
});

it('accepts seven stages and only the explicit shared agreement fields on an existing guide', () => {
  for (const step of [
    'checkin',
    'calendar',
    'priorities',
    'responsibilities',
    'dinners',
    'groceries',
    'summary',
  ]) {
    const command = {
      step,
      expectedVersion: 2,
      notes: {
        needs: 'Vila',
        together: 'Fredag',
        anticipation: 'Fika',
        omit: 'Städning',
        help: 'Hämta',
      },
    };
    expect(weeklyGuideCommand.safeParse(command).success).toBe(true);
    for (const notes of [
      { private: 'hidden' },
      { needs: 'a'.repeat(1001) },
      { needs: '\0' },
    ])
      expect(weeklyGuideCommand.safeParse({ ...command, notes }).success).toBe(
        false,
      );
  }
  expect(
    weeklyGuideCommand.safeParse({
      step: 'checkin',
      expectedVersion: 0,
      notes: { needs: 'not yet' },
    }).success,
  ).toBe(false);
});
