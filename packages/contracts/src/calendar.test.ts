import { it, expect } from 'vitest';
import {
  eventInput,
  eventUpdate,
  calendarQuery,
  eventSchema,
} from './calendar';
const common = {
  title: 'Vännernas middag',
  description: '',
  location: 'Hemma',
  category: 'activity',
  participantIds: [],
};
const timed = {
  ...common,
  kind: 'timed',
  localStart: '2027-01-08T18:00',
  timeZone: 'Europe/Stockholm',
  durationMinutes: 90,
  disambiguation: 'reject',
};
it('accepts explicit all-day and timed variants without inventing timestamps', () => {
  expect(eventInput.parse(timed)).toEqual(timed);
  expect(
    eventInput.parse({
      ...common,
      kind: 'all_day',
      startDate: '2027-01-01',
      endDate: '2027-02-01',
    }),
  ).toMatchObject({ kind: 'all_day', endDate: '2027-02-01' });
  for (const change of [
    { localStart: '2027-02-30T12:00' },
    { localStart: '2027-01-01T12:00Z' },
    { localStart: '2027-01-01T12:00:30' },
    { timeZone: 'Not/AZone' },
    { timeZone: '+01:00' },
    { durationMinutes: 0 },
    { durationMinutes: 1441 },
    { durationMinutes: 1.5 },
    { disambiguation: 'compatible' },
  ])
    expect(
      eventInput.safeParse({ ...timed, ...change }).success,
      JSON.stringify(change),
    ).toBe(false);
  for (const [startDate, endDate] of [
    ['2027-01-01', '2027-01-01'],
    ['2027-01-03', '2027-01-02'],
    ['2027-01-01', '2027-02-02'],
    ['1899-12-31', '1900-01-01'],
  ])
    expect(
      eventInput.safeParse({ ...common, kind: 'all_day', startDate, endDate })
        .success,
    ).toBe(false);
  expect(
    eventInput.safeParse({
      ...common,
      kind: 'all_day',
      startDate: '2200-12-31',
      endDate: '2201-01-01',
    }).success,
  ).toBe(true);
});
it('normalizes participant UUIDs and rejects duplicates and unversioned edits', () => {
  const id = '1c858d29-09f5-4eac-a4e3-1d3b3eb7caab';
  expect(
    eventInput.parse({ ...timed, participantIds: [id.toUpperCase()] })
      .participantIds,
  ).toEqual([id]);
  expect(
    eventInput.safeParse({ ...timed, participantIds: [id, id.toUpperCase()] })
      .success,
  ).toBe(false);
  expect(eventUpdate.safeParse({ ...timed, archived: false }).success).toBe(
    false,
  );
  expect(
    eventUpdate.safeParse({ ...timed, expectedVersion: 1, archived: false })
      .success,
  ).toBe(true);
});
it('bounds civil query ranges and preserves explicit response instants', () => {
  expect(calendarQuery.parse({ from: '2027-02-01', to: '2027-03-15' })).toEqual(
    { from: '2027-02-01', to: '2027-03-15' },
  );
  for (const range of [
    { from: '2027-02-01', to: '2027-03-16' },
    { from: '2027-02-01', to: '2027-02-01' },
    { from: '2200-12-31', to: '2201-01-02' },
  ])
    expect(calendarQuery.safeParse(range).success).toBe(false);
  const row = {
    ...timed,
    id: '00000000-0000-4000-8000-000000000001',
    workspaceId: '00000000-0000-4000-8000-000000000002',
    participants: [],
    archived: false,
    version: 1,
    display: {
      timeZone: 'Europe/Stockholm',
      localStart: '2027-01-08T18:00',
      localEnd: '2027-01-08T19:30',
      startOffset: '+01:00',
      endOffset: '+01:00',
    },
    startAt: '2027-01-08T17:00:00.000Z',
    endAt: '2027-01-08T18:30:00.000Z',
  };
  expect(eventSchema.parse(row)).toMatchObject({
    startAt: row.startAt,
    endAt: row.endAt,
  });
  expect(eventSchema.safeParse({ ...row, endAt: row.startAt }).success).toBe(
    false,
  );
});
it('preserves bounded calendar deep links through sign-in without accepting arbitrary queries', async () => {
  const { returnPath } = await import('./accounts');
  const path = '/workspaces/00000000-0000-4000-8000-000000000001/calendar';
  for (const suffix of [
    '',
    '?date=2027-01-08&view=day',
    '?view=month&date=2027-01-08',
  ])
    expect(returnPath.safeParse(path + suffix).success).toBe(true);
  for (const suffix of [
    '?date=2027-02-30&view=day',
    '?date=2027-01-08&view=unknown',
    '?date=2027-01-08&view=day&next=https://example.com',
    '?date=2027-01-08&date=2027-01-09',
  ])
    expect(returnPath.safeParse(path + suffix).success).toBe(false);
});
