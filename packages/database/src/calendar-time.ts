import { Temporal } from '@js-temporal/polyfill';
import {
  eventTimingInput,
  calendarQuery,
  type EventTimingInput,
  type EventTime,
} from '@kompass/contracts/calendar';
const instant = (value: Temporal.Instant) =>
  value.toString({ smallestUnit: 'millisecond' });
export function resolveEventTime(
  input: EventTimingInput,
  previous?: EventTime,
): EventTime {
  const time = eventTimingInput.parse(input);
  if (time.kind === 'all_day') return time;
  if (
    previous?.kind === 'timed' &&
    time.localStart === previous.localStart &&
    time.timeZone === previous.timeZone &&
    time.durationMinutes === previous.durationMinutes &&
    time.disambiguation === previous.disambiguation
  )
    return { ...time, startAt: previous.startAt, endAt: previous.endAt };
  const local = Temporal.PlainDateTime.from(time.localStart);
  const earlier = local.toZonedDateTime(time.timeZone, {
    disambiguation: 'earlier',
  });
  const later = local.toZonedDateTime(time.timeZone, {
    disambiguation: 'later',
  });
  if (
    !earlier.toPlainDateTime().equals(local) ||
    !later.toPlainDateTime().equals(local)
  )
    throw new Error('INVALID_LOCAL_TIME');
  if (
    earlier.epochNanoseconds !== later.epochNanoseconds &&
    time.disambiguation === 'reject'
  )
    throw new Error('AMBIGUOUS_LOCAL_TIME');
  const start = (time.disambiguation === 'later' ? later : earlier).toInstant();
  return {
    ...time,
    startAt: instant(start),
    endAt: instant(start.add({ minutes: time.durationMinutes })),
  };
}
export function calendarBounds(from: string, to: string, timeZone: string) {
  calendarQuery.parse({ from, to });
  // Start of day may be 01:00 or the next civil date, never assume 24 hours.
  const start = (date: string) =>
    instant(
      Temporal.PlainDate.from(date).toZonedDateTime(timeZone).toInstant(),
    );
  return { startAt: start(from), endAt: start(to) };
}

export function calendarDays(from: string, to: string, timeZone: string) {
  calendarQuery.parse({ from, to });
  const days = [];
  for (
    let day = Temporal.PlainDate.from(from);
    day.toString() < to;
    day = day.add({ days: 1 })
  ) {
    const date = day.toString();
    days.push({
      date,
      ...calendarBounds(date, day.add({ days: 1 }).toString(), timeZone),
    });
  }
  return days;
}
