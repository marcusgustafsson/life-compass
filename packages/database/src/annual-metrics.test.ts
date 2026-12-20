import { milestoneProgress, isOverdue } from './annual-metrics';
import { it, expect } from 'vitest';
import { numericProgress, localDate } from './annual-metrics';
it('calculates increasing and decreasing progress without mixing goal types or dividing by zero', () => {
  expect(numericProgress('0', '25', '100')).toBe(25);
  expect(numericProgress('100', '75', '50')).toBe(50);
  expect(numericProgress('0', '-1', '10')).toBe(0);
  expect(numericProgress('0', '12', '10')).toBe(100);
  expect(numericProgress('4', '4', '4')).toBeNull();
});
it('preserves decimal precision before rounding the displayed percentage', () => {
  expect(numericProgress('0', '0.001', '0.003')).toBe(33.3);
  expect(numericProgress('0', '0.002', '0.003')).toBe(66.7);
  expect(
    numericProgress(
      '1000000000000.001',
      '1000000000000.002',
      '1000000000000.003',
    ),
  ).toBe(50);
});
it('derives the local date using the persisted time zone at year and DST boundaries', () => {
  const instant = new Date('2027-01-01T00:30:00Z');
  expect(localDate(instant, 'Europe/Stockholm')).toBe('2027-01-01');
  expect(localDate(instant, 'America/Los_Angeles')).toBe('2026-12-31');
  expect(localDate(new Date('2026-03-29T01:30:00Z'), 'Europe/Stockholm')).toBe(
    '2026-03-29',
  );
});
it('counts only eligible milestones and derives overdue from the supplied local date', () => {
  const rows = [
    { status: 'completed', archived: false, targetDate: '2026-01-01' },
    { status: 'paused', archived: false, targetDate: '2026-01-01' },
    { status: 'planned', archived: false, targetDate: '2026-12-31' },
    { status: 'planned', archived: true, targetDate: '2026-01-01' },
  ];
  expect(milestoneProgress(rows)).toEqual({
    completed: 1,
    eligible: 2,
    paused: 1,
    percent: 50,
  });
  expect(milestoneProgress([rows[1]!])).toEqual({
    completed: 0,
    eligible: 0,
    paused: 1,
    percent: null,
  });
  expect(isOverdue(rows[2]!, '2026-12-31')).toBe(false);
  expect(isOverdue(rows[2]!, '2027-01-01')).toBe(true);
  expect(rows.filter((x) => isOverdue(x, '2026-12-31'))).toHaveLength(0);
});
