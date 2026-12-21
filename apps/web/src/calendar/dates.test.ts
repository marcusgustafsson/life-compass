import { it, expect } from 'vitest';
import { calendarRange, shiftDate, addDays, eventOnDay } from './dates';
it('uses Monday weeks, real month lengths and bounded calendar navigation', () => {
  expect(calendarRange('2027-01-01', 'week')).toEqual({
    from: '2026-12-28',
    to: '2027-01-04',
  });
  expect(calendarRange('2028-02-15', 'month')).toEqual({
    from: '2028-02-01',
    to: '2028-03-01',
  });
  expect(shiftDate('2027-01-31', 'month', 1)).toBe('2027-02-28');
  expect(shiftDate('1900-01-01', 'day', -1)).toBe('1900-01-01');
  expect(shiftDate('2200-12-31', 'week', 1)).toBe('2200-12-31');
  expect(calendarRange('2200-12-31', 'week').to).toBe('2201-01-01');
  expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
});
it('uses authoritative day instants for overlaps and civil dates for all-day events', () => {
  const day = {
    date: '2027-03-28',
    intervals: [
      {
        startAt: '2027-03-27T23:00:00.000Z',
        endAt: '2027-03-28T22:00:00.000Z',
      },
    ],
    startAt: '2027-03-27T23:00:00.000Z',
    endAt: '2027-03-28T22:00:00.000Z',
  };
  const time = {
    kind: 'timed' as const,
    localStart: '2027-03-28T23:00',
    timeZone: 'UTC',
    durationMinutes: 60,
    disambiguation: 'reject' as const,
    startAt: '2027-03-28T22:00:00.000Z',
    endAt: '2027-03-28T23:00:00.000Z',
  };
  expect(eventOnDay(time, day)).toBe(false);
  expect(
    eventOnDay({ ...time, startAt: '2027-03-28T21:59:00.000Z' }, day),
  ).toBe(true);
  expect(
    eventOnDay(time, {
      ...day,
      startAt: day.endAt,
      endAt: day.endAt,
      intervals: [],
    }),
  ).toBe(false);
  expect(
    eventOnDay(
      { kind: 'all_day', startDate: '2027-03-27', endDate: '2027-03-29' },
      day,
    ),
  ).toBe(true);
  expect(
    eventOnDay(
      { kind: 'all_day', startDate: '2027-03-27', endDate: '2027-03-28' },
      day,
    ),
  ).toBe(false);
});
