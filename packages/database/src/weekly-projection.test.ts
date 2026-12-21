import { it, expect } from 'vitest';
import { weeklyOverlaps } from './weekly-projection';
import { calendarIntervals } from './calendar-time';

const span = (startAt: string, endAt: string) => ({ startAt, endAt });
const timed = (id: string, start: string, end: string, archived = false) => ({
  id,
  kind: 'timed' as const,
  archived,
  ...span(start, end),
});
const bounds = [span('2026-12-27T23:00:00.000Z', '2027-01-03T23:00:00.000Z')];
it('counts actual half-open overlaps, ignoring adjacent, all-day and archived entries', () => {
  const events = [
    timed('a', '2027-01-01T10:00:00.000Z', '2027-01-01T12:00:00.000Z'),
    timed('b', '2027-01-01T11:00:00.000Z', '2027-01-01T11:30:00.000Z'),
    timed('c', '2027-01-01T12:00:00.000Z', '2027-01-01T13:00:00.000Z'),
    timed('d', '2027-01-01T11:00:00.000Z', '2027-01-01T14:00:00.000Z', true),
    { id: 'e', kind: 'all_day' as const, archived: false },
  ];
  expect(weeklyOverlaps(events, bounds)).toEqual({
    total: 1,
    pairs: [
      {
        firstId: 'a',
        secondId: 'b',
        intervals: [
          span('2027-01-01T11:00:00.000Z', '2027-01-01T11:30:00.000Z'),
        ],
      },
    ],
  });
  expect(weeklyOverlaps([...events].reverse(), bounds)).toEqual(
    weeklyOverlaps(events, bounds),
  );
});

it('clips each pair against the selected civil intervals, excluding rollback holes', () => {
  const intervals = [
    span('2009-11-01T02:30:00.000Z', '2009-11-01T02:31:00.000Z'),
    span('2009-11-01T03:30:00.000Z', '2009-11-02T03:30:00.000Z'),
  ];
  expect(
    weeklyOverlaps(
      [
        timed('a', '2009-11-01T02:00:00.000Z', '2009-11-01T04:00:00.000Z'),
        timed('b', '2009-11-01T02:45:00.000Z', '2009-11-01T03:00:00.000Z'),
      ],
      intervals,
    ),
  ).toEqual({ total: 0, pairs: [] });
  expect(
    weeklyOverlaps(
      [
        timed('a', '2009-11-01T02:00:00.000Z', '2009-11-01T04:00:00.000Z'),
        timed('b', '2009-11-01T02:30:00.000Z', '2009-11-01T03:45:00.000Z'),
      ],
      intervals,
    ),
  ).toEqual({
    total: 1,
    pairs: [
      {
        firstId: 'a',
        secondId: 'b',
        intervals: [
          intervals[0],
          span('2009-11-01T03:30:00.000Z', '2009-11-01T03:45:00.000Z'),
        ],
      },
    ],
  });
});

it('uses server-resolved Stockholm DST week boundaries', () => {
  const intervals = calendarIntervals(
    '2027-03-22',
    '2027-03-29',
    'Europe/Stockholm',
  );
  expect(intervals).toEqual([
    span('2027-03-21T23:00:00.000Z', '2027-03-28T22:00:00.000Z'),
  ]);
  expect(
    weeklyOverlaps(
      [
        timed('a', '2027-03-28T21:30:00.000Z', '2027-03-28T23:00:00.000Z'),
        timed('b', '2027-03-28T21:45:00.000Z', '2027-03-28T22:30:00.000Z'),
      ],
      intervals,
    ).pairs[0]!.intervals,
  ).toEqual([span('2027-03-28T21:45:00.000Z', '2027-03-28T22:00:00.000Z')]);
});

it('bounds returned details at fifty deterministic pairs without understating the total', () => {
  const events = Array.from({ length: 12 }, (_, i) =>
    timed(
      String(i).padStart(2, '0'),
      '2027-01-01T10:00:00.000Z',
      '2027-01-01T11:00:00.000Z',
    ),
  );
  const result = weeklyOverlaps(events, bounds);
  expect(result.total).toBe(66);
  expect(result.pairs).toHaveLength(50);
  expect(result).toEqual(weeklyOverlaps([...events].reverse(), bounds));
});
