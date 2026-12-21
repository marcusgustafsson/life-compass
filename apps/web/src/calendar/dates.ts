import type {
  CalendarDay,
  CalendarMode,
  EventTime,
} from '@kompass/contracts/calendar';
export const firstDate = '1900-01-01',
  lastDate = '2200-12-31';
const date = (value: string) => new Date(value + 'T00:00:00Z');
const iso = (value: Date) => value.toISOString().slice(0, 10);
const clamp = (value: string) =>
  value < firstDate ? firstDate : value > lastDate ? lastDate : value;
export function addDays(value: string, count: number) {
  const result = date(value);
  result.setUTCDate(result.getUTCDate() + count);
  return iso(result);
}
export function calendarRange(value: string, mode: CalendarMode) {
  let from = value,
    to = addDays(value, 1);
  if (mode === 'week') {
    from = addDays(value, -((date(value).getUTCDay() + 6) % 7));
    to = addDays(from, 7);
  }
  if (mode === 'month') {
    from = value.slice(0, 7) + '-01';
    const next = date(from);
    next.setUTCMonth(next.getUTCMonth() + 1);
    to = iso(next);
  }
  return {
    from: from < firstDate ? firstDate : from,
    to: to > '2201-01-01' ? '2201-01-01' : to,
  };
}
export function shiftDate(
  value: string,
  mode: CalendarMode,
  direction: number,
) {
  if (mode !== 'month')
    return clamp(addDays(value, direction * (mode === 'week' ? 7 : 1)));
  const result = date(value),
    day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + direction);
  const last = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return clamp(iso(result));
}
export function eventOnDay(event: EventTime, day: CalendarDay) {
  return event.kind === 'all_day'
    ? event.startDate <= day.date && event.endDate > day.date
    : Date.parse(day.startAt) < Date.parse(day.endAt) &&
        Date.parse(event.startAt) < Date.parse(day.endAt) &&
        Date.parse(event.endAt) > Date.parse(day.startAt);
}
export const calendarPath = (w: string, date: string, view: CalendarMode) =>
  '/workspaces/' + w + '/calendar?' + new URLSearchParams({ date, view });
export function instantDate(value: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value));
  return ['year', 'month', 'day']
    .map((type) => parts.find((p) => p.type === type)!.value)
    .join('-');
}
export const dateLabel = (value: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date(value));
export const timeLabel = (value: string, timeZone: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
