import { it, expect } from 'vitest';
import { resolveReminderTime } from './reminder-time';
const input = {
  localStart: '2027-10-31T02:30',
  timeZone: 'Europe/Stockholm',
  disambiguation: 'reject' as const,
};

it('rejects gaps and asks for an explicit repeated-hour choice', () => {
  const now = new Date('2027-03-01T00:00Z');
  expect(() =>
    resolveReminderTime({ ...input, localStart: '2027-03-28T02:30' }, now),
  ).toThrow('INVALID_LOCAL_TIME');
  expect(() => resolveReminderTime(input, now)).toThrow('AMBIGUOUS_LOCAL_TIME');
  const earlier = resolveReminderTime(
    { ...input, disambiguation: 'earlier' },
    now,
  );
  const later = resolveReminderTime({ ...input, disambiguation: 'later' }, now);
  expect(earlier).toEqual({
    dueAt: '2027-10-31T00:30:00.000Z',
    sourceOffset: '+02:00',
  });
  expect(later).toEqual({
    dueAt: '2027-10-31T01:30:00.000Z',
    sourceOffset: '+01:00',
  });
});
it('requires a future instant within exactly366 days', () => {
  const now = new Date('2027-01-01T00:00Z');
  const utc = { ...input, timeZone: 'UTC', localStart: '2028-01-02T00:00' };
  expect(resolveReminderTime(utc, now).dueAt).toBe('2028-01-02T00:00:00.000Z');
  for (const localStart of [
    '2028-01-02T00:01',
    '2027-01-01T00:00',
    '2026-12-31T23:59',
  ])
    expect(() => resolveReminderTime({ ...utc, localStart }, now)).toThrow(
      'INVALID_INPUT',
    );
  expect(() =>
    resolveReminderTime({ ...utc, timeZone: 'Not/A_Zone' }, now),
  ).toThrow();
});
it('retains stored instants and offsets for metadata-only edits, including overdue reminders', () => {
  const previous = {
    ...input,
    disambiguation: 'earlier' as const,
    dueAt: '2027-10-30T23:30:00.000Z',
    sourceOffset: '+03:00',
  };
  expect(
    resolveReminderTime(previous, new Date('2028-01-01T00:00Z'), previous),
  ).toEqual({ dueAt: previous.dueAt, sourceOffset: previous.sourceOffset });
  expect(() =>
    resolveReminderTime(
      { ...previous, localStart: '2027-10-31T03:30' },
      new Date('2028-01-01T00:00Z'),
      previous,
    ),
  ).toThrow('INVALID_INPUT');
});
it('supports previously accepted fixed-offset workspaces and a future second occurrence before local now', () => {
  const now = new Date('2027-01-01T00:00:00Z');
  for (const [zone, dueAt, sourceOffset] of [
    ['+02:00', '2027-01-02T08:00:00.000Z', '+02:00'],
    ['-03:30', '2027-01-02T13:30:00.000Z', '-03:30'],
  ]) {
    expect(
      resolveReminderTime(
        {
          localStart: '2027-01-02T10:00',
          timeZone: zone!,
          disambiguation: 'reject',
        },
        now,
      ),
    ).toEqual({ dueAt, sourceOffset });
  }
  expect(
    resolveReminderTime(
      {
        localStart: '2027-10-31T02:30',
        timeZone: 'Europe/Stockholm',
        disambiguation: 'later',
      },
      new Date('2027-10-31T00:45:00Z'),
    ).dueAt,
  ).toBe('2027-10-31T01:30:00.000Z');
});
