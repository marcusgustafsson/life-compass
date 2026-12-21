import { it, expect } from 'vitest';
import { goalInput, goalSchema } from './annual';
import { returnPath } from './accounts';
const base = {
  type: 'qualitative',
  title: 'Vila',
  description: '',
  motivation: '',
  progressNote: '',
  areaId: null,
  status: 'planned',
  baseline: null,
  current: null,
  target: null,
  unit: '',
};
it('accepts explicit financial and frequency goals with dates and rejects mismatched or unbounded values', () => {
  const financial = {
    ...base,
    type: 'financial',
    baseline: '0',
    current: '25.50',
    target: '100',
    currency: 'SEK',
  };
  expect(goalInput.safeParse(financial).success).toBe(true);
  expect(goalInput.safeParse({ ...financial, current: '0.001' }).success).toBe(
    false,
  );
  expect(goalInput.safeParse({ ...financial, currency: 'sek' }).success).toBe(
    false,
  );
  const frequency = {
    ...base,
    type: 'frequency',
    periodStart: '2027-01-01',
    periodEnd: '2027-01-31',
    currentCount: 2,
    targetCount: 4,
  };
  expect(goalInput.safeParse(frequency).success).toBe(true);
  for (const body of [
    { ...frequency, currentCount: 1.5 },
    { ...frequency, targetCount: 0 },
    { ...frequency, currentCount: 1000000001 },
    { ...base, startDate: '2027-03-01', targetDate: '2027-01-01' },
    { ...base, currency: 'SEK' },
  ])
    expect(goalInput.safeParse(body).success).toBe(false);
});
it('keeps older captured goal DTOs readable and bounds standalone goal deep links', () => {
  expect(
    goalSchema.safeParse({
      ...base,
      id: '00000000-0000-4000-8000-000000000001',
      workspaceId: '00000000-0000-4000-8000-000000000002',
      archived: false,
      version: 1,
      progress: { percent: null },
    }).success,
  ).toBe(true);
  const path = '/workspaces/00000000-0000-4000-8000-000000000001/goals';
  expect(returnPath.safeParse(path).success).toBe(true);
  expect(returnPath.safeParse(path + '/../elsewhere').success).toBe(false);
});
