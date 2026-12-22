import type { CalendarDay } from '@kompass/contracts/calendar';
import { addDays } from './dates';

export function weekNumber(monday: string) {
  const thursday = addDays(monday, 3);
  return (
    1 +
    Math.floor(
      (Date.parse(thursday) - Date.parse(thursday.slice(0, 4) + '-01-01')) /
        604800000,
    )
  );
}

export function regularDay(day: CalendarDay) {
  return (
    day.intervals.length === 1 &&
    day.intervals[0]?.startAt === day.startAt &&
    day.intervals[0]?.endAt === day.endAt &&
    Date.parse(day.endAt) - Date.parse(day.startAt) === 86400000
  );
}

type Span = { startAt: string; endAt: string };
// The server partitions days at transitions. Only a single regular interval
// supports a one-to-one mapping between elapsed minutes and clock labels.
export function layout<T extends Span>(day: CalendarDay, items: T[]) {
  if (!regularDay(day)) return null;
  const offset = (iso: string) =>
    (Date.parse(iso) - Date.parse(day.startAt)) / 60000;
  const blocks = items
    .map((event) => ({
      event,
      start: Math.max(0, offset(event.startAt)),
      end: Math.min(1440, offset(event.endAt)),
      lane: 0,
      width: 1,
    }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let first = 0;
  let ends: number[] = [];
  const finish = (until: number) => {
    for (let i = first; i < until; i++) blocks[i]!.width = ends.length;
    first = until;
    ends = [];
  };
  for (const [index, block] of blocks.entries()) {
    // 64px per hour. Dense clusters use the full agenda instead of tiny buttons.
    if (block.end - block.start < 25) return null;
    if (ends.every((end) => end <= block.start)) finish(index);
    const free = ends.findIndex((end) => end <= block.start);
    block.lane = free === -1 ? ends.length : free;
    if (block.lane >= 2) return null;
    ends[block.lane] = block.end;
  }
  finish(blocks.length);
  return blocks;
}

export const rangeLabel = (first: string, last: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatRange(new Date(first), new Date(last));
export const weekday = (date: string) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'UTC', weekday: 'short' })
    .format(new Date(date))
    .replace('.', '');
export const clock = (minute: number) =>
  String(Math.floor(minute / 60)).padStart(2, '0') +
  ':' +
  String(minute % 60).padStart(2, '0');

export function workspaceDateFormat(timeZone: string) {
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    // Keep authoritative server times usable in browsers missing this zone.
    return undefined;
  }
}
