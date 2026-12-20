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
