import { it, expect } from 'vitest';
import { recurrenceInput } from '@kompass/contracts/recurrence';
import { expandSeries } from './recurrence-dates';
const task = (
  start: string,
  until: string,
  frequency = 'daily',
  interval = 1,
  extra: object = {},
) =>
  recurrenceInput.parse({
    kind: 'task',
    template: { title: 'Återkommande', plannedDate: start, ...extra },
    rule: { frequency, interval, until },
  });
const timed = (
  start: string,
  until: string,
  timeZone = 'Europe/Stockholm',
  disambiguation = 'reject',
) =>
  recurrenceInput.parse({
    kind: 'event',
    template: {
      title: 'Stund',
      description: '',
      location: '',
      category: 'recovery',
      participantIds: [],
      kind: 'timed',
      localStart: start,
      timeZone,
      durationMinutes: 60,
      disambiguation,
    },
    rule: { frequency: 'daily', interval: 1, until },
  });
it('anchors monthly cadence to the original numbered day without clamping drift', () => {
  const result = expandSeries(task('2028-01-31', '2028-05-31', 'monthly'));
  expect(result.occurrences.map((x) => x.date)).toEqual([
    '2028-01-31',
    '2028-03-31',
    '2028-05-31',
  ]);
  expect(result.skipped).toEqual([
    { candidate: '2028-02-31', reason: 'missing_month_day' },
    { candidate: '2028-04-31', reason: 'missing_month_day' },
  ]);
});
it('keeps weekly intervals on the anchor weekday', () => {
  expect(
    expandSeries(task('2027-01-04', '2027-02-02', 'weekly', 2)).occurrences.map(
      (x) => x.date,
    ),
  ).toEqual(['2027-01-04', '2027-01-18', '2027-02-01']);
});
it('crosses leap day using civil dates and preserves due-date offsets with independent templates', () => {
  const input = task('2028-02-28', '2028-03-03', 'daily', 2, {
    dueDate: '2028-03-01',
    checklist: ['Ta fram'],
  });
  const result = expandSeries(input);
  expect(result.occurrences.map((x) => x.date)).toEqual([
    '2028-02-28',
    '2028-03-01',
    '2028-03-03',
  ]);
  expect(result.occurrences.map((x) => x.template)).toMatchObject([
    {
      plannedDate: '2028-02-28',
      dueDate: '2028-03-01',
      checklist: ['Ta fram'],
    },
    {
      plannedDate: '2028-03-01',
      dueDate: '2028-03-03',
      checklist: ['Ta fram'],
    },
    {
      plannedDate: '2028-03-03',
      dueDate: '2028-03-05',
      checklist: ['Ta fram'],
    },
  ]);
  if (result.kind !== 'task') throw new Error('Expected task series');
  result.occurrences[0]!.template.checklist[0] = 'Ändrat';
  expect(result.occurrences[1]!.template.checklist).toEqual(['Ta fram']);
  expect(input.template).toMatchObject({ checklist: ['Ta fram'] });
});
it('materializes the full permitted horizon and rejects unrepresentable generated dates', () => {
  expect(
    expandSeries(task('2027-01-01', '2028-01-01')).occurrences,
  ).toHaveLength(366);
  expect(() =>
    expandSeries(
      task('2200-12-30', '2200-12-31', 'daily', 1, { dueDate: '2200-12-31' }),
    ),
  ).toThrow('INVALID_INPUT');
});
it('keeps all-day civil spans independent of clock changes', () => {
  const result = expandSeries(
    recurrenceInput.parse({
      kind: 'event',
      template: {
        title: 'Vila',
        description: '',
        location: '',
        category: 'recovery',
        participantIds: [],
        kind: 'all_day',
        startDate: '2027-01-30',
        endDate: '2027-02-02',
      },
      rule: { frequency: 'weekly', interval: 1, until: '2027-02-06' },
    }),
  );
  expect(result.occurrences.map((x) => x.template)).toMatchObject([
    { startDate: '2027-01-30', endDate: '2027-02-02' },
    { startDate: '2027-02-06', endDate: '2027-02-09' },
  ]);
});
it('skips nonexistent local appointments explicitly while keeping wall-clock cadence', () => {
  const result = expandSeries(timed('2027-03-27T02:30', '2027-03-29'));
  expect(result.occurrences.map((x) => x.resolvedTime)).toMatchObject([
    { startAt: '2027-03-27T01:30:00.000Z', endAt: '2027-03-27T02:30:00.000Z' },
    { startAt: '2027-03-29T00:30:00.000Z', endAt: '2027-03-29T01:30:00.000Z' },
  ]);
  expect(result.skipped).toEqual([
    { candidate: '2027-03-28', reason: 'nonexistent_time' },
  ]);
});
it('requires a deliberate overlap choice across a series', () => {
  expect(() => expandSeries(timed('2027-10-30T02:30', '2027-11-01'))).toThrow(
    'AMBIGUOUS_LOCAL_TIME',
  );
  const earlier = expandSeries(
    timed('2027-10-30T02:30', '2027-11-01', 'Europe/Stockholm', 'earlier'),
  );
  const later = expandSeries(
    timed('2027-10-30T02:30', '2027-11-01', 'Europe/Stockholm', 'later'),
  );
  expect(earlier.occurrences[1]!.resolvedTime).toMatchObject({
    startAt: '2027-10-31T00:30:00.000Z',
  });
  expect(later.occurrences[1]!.resolvedTime).toMatchObject({
    startAt: '2027-10-31T01:30:00.000Z',
  });
});
it('handles half-hour transitions without replacing them with one-hour assumptions', () => {
  const result = expandSeries(
    timed('2027-10-02T02:15', '2027-10-04', 'Australia/Lord_Howe'),
  );
  expect(result.occurrences.map((x) => x.resolvedTime)).toMatchObject([
    { startAt: '2027-10-01T15:45:00.000Z' },
    { startAt: '2027-10-03T15:15:00.000Z' },
  ]);
  expect(result.skipped).toEqual([
    { candidate: '2027-10-03', reason: 'nonexistent_time' },
  ]);
});
