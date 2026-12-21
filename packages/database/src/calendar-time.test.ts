import { it, expect } from 'vitest';
import { calendarBounds, resolveEventTime } from './calendar-time';
import type { EventTimingInput } from '@kompass/contracts/calendar';
const time = (
  localStart: string,
  extra: Partial<Extract<EventTimingInput, { kind: 'timed' }>> = {},
): Extract<EventTimingInput, { kind: 'timed' }> => ({
  kind: 'timed',
  localStart,
  timeZone: 'Europe/Stockholm',
  durationMinutes: 90,
  disambiguation: 'reject',
  ...extra,
});
it('resolves ordinary time and elapsed durations across a clock transition', () => {
  expect(resolveEventTime(time('2027-01-08T18:00'))).toMatchObject({
    startAt: '2027-01-08T17:00:00.000Z',
    endAt: '2027-01-08T18:30:00.000Z',
  });
  expect(resolveEventTime(time('2027-03-28T01:30'))).toMatchObject({
    startAt: '2027-03-28T00:30:00.000Z',
    endAt: '2027-03-28T02:00:00.000Z',
  });
  expect(
    resolveEventTime(time('2027-01-01T00:15', { timeZone: 'Asia/Kolkata' })),
  ).toMatchObject({ startAt: '2026-12-31T18:45:00.000Z' });
});
it('rejects gaps and requires an explicit choice for a repeated clock time', () => {
  for (const disambiguation of ['reject', 'earlier', 'later'] as const)
    expect(() =>
      resolveEventTime(time('2027-03-28T02:30', { disambiguation })),
    ).toThrow('INVALID_LOCAL_TIME');
  expect(() => resolveEventTime(time('2027-10-31T02:30'))).toThrow(
    'AMBIGUOUS_LOCAL_TIME',
  );
  expect(
    resolveEventTime(time('2027-10-31T02:30', { disambiguation: 'earlier' })),
  ).toMatchObject({ startAt: '2027-10-31T00:30:00.000Z' });
  expect(
    resolveEventTime(time('2027-10-31T02:30', { disambiguation: 'later' })),
  ).toMatchObject({ startAt: '2027-10-31T01:30:00.000Z' });
});
it('handles half-hour transitions and a skipped civil date without assuming one-hour DST', () => {
  const zone = { timeZone: 'Australia/Lord_Howe' };
  expect(() => resolveEventTime(time('2027-10-03T02:15', zone))).toThrow(
    'INVALID_LOCAL_TIME',
  );
  expect(() => resolveEventTime(time('2027-04-04T01:45', zone))).toThrow(
    'AMBIGUOUS_LOCAL_TIME',
  );
  expect(
    resolveEventTime(
      time('2027-04-04T01:45', { ...zone, disambiguation: 'earlier' }),
    ),
  ).toMatchObject({ startAt: '2027-04-03T14:45:00.000Z' });
  expect(
    resolveEventTime(
      time('2027-04-04T01:45', { ...zone, disambiguation: 'later' }),
    ),
  ).toMatchObject({ startAt: '2027-04-03T15:15:00.000Z' });
  expect(() =>
    resolveEventTime(time('2011-12-30T12:00', { timeZone: 'Pacific/Apia' })),
  ).toThrow('INVALID_LOCAL_TIME');
});
it('uses real starts of days for 23/25-hour and midnight-transition ranges', () => {
  expect(
    calendarBounds('2027-03-28', '2027-03-29', 'Europe/Stockholm'),
  ).toEqual({
    startAt: '2027-03-27T23:00:00.000Z',
    endAt: '2027-03-28T22:00:00.000Z',
  });
  expect(
    calendarBounds('2027-10-31', '2027-11-01', 'Europe/Stockholm'),
  ).toEqual({
    startAt: '2027-10-30T22:00:00.000Z',
    endAt: '2027-10-31T23:00:00.000Z',
  });
  expect(
    calendarBounds('2019-09-08', '2019-09-09', 'America/Santiago'),
  ).toEqual({
    startAt: '2019-09-08T04:00:00.000Z',
    endAt: '2019-09-09T03:00:00.000Z',
  });
  expect(calendarBounds('2011-12-30', '2011-12-31', 'Pacific/Apia')).toEqual({
    startAt: '2011-12-30T10:00:00.000Z',
    endAt: '2011-12-30T10:00:00.000Z',
  });
});
it('keeps all-day civil dates and previously resolved instants on metadata-only edits', () => {
  const allDay = {
    kind: 'all_day' as const,
    startDate: '2027-03-28',
    endDate: '2027-03-30',
  };
  expect(resolveEventTime(allDay)).toEqual(allDay);
  const input = time('2027-01-08T18:00');
  // Represents a stored appointment resolved under a previous zone database.
  const previous = {
    ...input,
    startAt: '2027-01-08T16:00:00.000Z',
    endAt: '2027-01-08T17:30:00.000Z',
  };
  expect(resolveEventTime(input, previous)).toEqual(previous);
  expect(
    resolveEventTime({ ...input, durationMinutes: 30 }, previous),
  ).toMatchObject({
    startAt: '2027-01-08T17:00:00.000Z',
    endAt: '2027-01-08T17:30:00.000Z',
  });
});
it('enumerates authoritative display-day boundaries including a skipped date', async () => {
  const { calendarDays } = await import('./calendar-time');
  const days = calendarDays('2011-12-29', '2012-01-01', 'Pacific/Apia');
  expect(days.map((day) => day.date)).toEqual([
    '2011-12-29',
    '2011-12-30',
    '2011-12-31',
  ]);
  expect(days[1]!.startAt).toBe(days[1]!.endAt);
  expect(days[0]!.endAt).toBe(days[2]!.startAt);
});
it('splits a civil date when a midnight rollback temporarily enters the following date', async () => {
  const { calendarDays } = await import('./calendar-time');
  const days = calendarDays('2009-10-31', '2009-11-02', 'America/St_Johns');
  expect(days[0]).toMatchObject({
    intervals: [
      {
        startAt: '2009-10-31T02:30:00.000Z',
        endAt: '2009-11-01T02:30:00.000Z',
      },
      {
        startAt: '2009-11-01T02:31:00.000Z',
        endAt: '2009-11-01T03:30:00.000Z',
      },
    ],
  });
  expect(days[1]).toMatchObject({
    intervals: [
      {
        startAt: '2009-11-01T02:30:00.000Z',
        endAt: '2009-11-01T02:31:00.000Z',
      },
      {
        startAt: '2009-11-01T03:30:00.000Z',
        endAt: '2009-11-02T03:30:00.000Z',
      },
    ],
  });
});
