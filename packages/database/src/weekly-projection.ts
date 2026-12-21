import type { WeeklyOverlaps } from '@kompass/contracts/weekly';

type Interval = { startAt: string; endAt: string };
type OverlapEvent = { id: string; archived: boolean } & (
  { kind: 'all_day' } | ({ kind: 'timed' } & Interval)
);

export function weeklyOverlaps(
  events: OverlapEvent[],
  selectedIntervals: Interval[],
): WeeklyOverlaps {
  const timed = events
    .filter((event) => event.kind === 'timed' && !event.archived)
    .map((event) => {
      if (event.kind !== 'timed') throw new Error('INVALID_INPUT');
      return {
        id: event.id,
        start: Date.parse(event.startAt),
        end: Date.parse(event.endAt),
      };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const bounds = selectedIntervals
    .map(({ startAt, endAt }) => ({
      start: Date.parse(startAt),
      end: Date.parse(endAt),
    }))
    .sort((a, b) => a.start - b.start);
  const pairs: WeeklyOverlaps['pairs'] = [];
  let total = 0;
  for (let i = 0; i < timed.length; i++) {
    const first = timed[i]!;
    for (const second of timed.slice(i + 1)) {
      const start = Math.max(first.start, second.start);
      const end = Math.min(first.end, second.end);
      if (start >= end) continue;
      const clipped: { start: number; end: number }[] = [];
      for (const bound of bounds) {
        const from = Math.max(start, bound.start),
          to = Math.min(end, bound.end);
        if (from >= to) continue;
        const previous = clipped.at(-1);
        if (previous && from <= previous.end)
          previous.end = Math.max(previous.end, to);
        else clipped.push({ start: from, end: to });
      }
      if (!clipped.length) continue;
      total++;
      if (pairs.length < 50)
        pairs.push({
          firstId: first.id,
          secondId: second.id,
          intervals: clipped.map(({ start, end }) => ({
            startAt: new Date(start).toISOString(),
            endAt: new Date(end).toISOString(),
          })),
        });
    }
  }
  return { total, pairs };
}
