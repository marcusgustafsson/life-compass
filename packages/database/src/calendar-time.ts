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
// A civil date can have disjoint instant intervals when a rollback crosses
// midnight. Partition the UTC search window at real offset transitions and
// intersect each constant-offset segment with the requested civil interval.
export function calendarIntervals(from: string, to: string, timeZone: string) {
  calendarQuery.parse({ from, to });
  const localStart =
    Temporal.PlainDate.from(from).toZonedDateTime('UTC').epochMilliseconds;
  const localEnd =
    Temporal.PlainDate.from(to).toZonedDateTime('UTC').epochMilliseconds;
  const margin = 2 * 86400000; // Named-zone offsets are less than 24 hours.
  const limit = localEnd + margin;
  let cursor = localStart - margin;
  const ranges: { start: number; end: number }[] = [];
  while (cursor < limit) {
    const zoned =
      Temporal.Instant.fromEpochMilliseconds(cursor).toZonedDateTimeISO(
        timeZone,
      );
    const transition = zoned.getTimeZoneTransition('next');
    const end = Math.min(transition?.epochMilliseconds ?? limit, limit);
    const offset = zoned.offsetNanoseconds / 1000000;
    const startAt = Math.max(cursor, localStart - offset),
      endAt = Math.min(end, localEnd - offset);
    if (startAt < endAt) {
      const previous = ranges.at(-1);
      if (previous?.end === startAt) previous.end = endAt;
      else ranges.push({ start: startAt, end: endAt });
    }
    cursor = end;
  }
  return ranges.map(({ start, end }) => ({
    startAt: instant(Temporal.Instant.fromEpochMilliseconds(start)),
    endAt: instant(Temporal.Instant.fromEpochMilliseconds(end)),
  }));
}
export function calendarBounds(from: string, to: string, timeZone: string) {
  const intervals = calendarIntervals(from, to, timeZone);
  const empty = () =>
    instant(
      Temporal.PlainDate.from(from).toZonedDateTime(timeZone).toInstant(),
    );
  return {
    startAt: intervals[0]?.startAt ?? empty(),
    endAt: intervals.at(-1)?.endAt ?? empty(),
  };
}
export function calendarDays(from: string, to: string, timeZone: string) {
  calendarQuery.parse({ from, to });
  const days = [];
  for (
    let day = Temporal.PlainDate.from(from);
    day.toString() < to;
    day = day.add({ days: 1 })
  ) {
    const date = day.toString(),
      next = day.add({ days: 1 }).toString();
    const intervals = calendarIntervals(date, next, timeZone);
    const empty = () => instant(day.toZonedDateTime(timeZone).toInstant());
    days.push({
      date,
      intervals,
      startAt: intervals[0]?.startAt ?? empty(),
      endAt: intervals.at(-1)?.endAt ?? empty(),
    });
  }
  return days;
}
export function calendarDisplay(
  startAt: string,
  endAt: string,
  timeZone: string,
) {
  const start = Temporal.Instant.from(startAt).toZonedDateTimeISO(timeZone),
    end = Temporal.Instant.from(endAt).toZonedDateTimeISO(timeZone);
  return {
    timeZone,
    localStart: start.toPlainDateTime().toString({ smallestUnit: 'minute' }),
    localEnd: end.toPlainDateTime().toString({ smallestUnit: 'minute' }),
    startOffset: start.offset,
    endOffset: end.offset,
  };
}
