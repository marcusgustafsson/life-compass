import { Temporal } from '@js-temporal/polyfill';
import {
  reminderHorizonDays,
  type ReminderInput,
} from '@kompass/contracts/reminders';
import { resolveEventTime, calendarDisplay } from './calendar-time';

type Timing = Pick<ReminderInput, 'localStart' | 'timeZone' | 'disambiguation'>;
type Resolved = { dueAt: string; sourceOffset: string };
export function resolveReminderTime(
  input: Timing,
  now: Date,
  previous?: Timing & Resolved,
): Resolved {
  if (
    previous &&
    input.localStart === previous.localStart &&
    input.timeZone === previous.timeZone &&
    input.disambiguation === previous.disambiguation
  )
    return { dueAt: previous.dueAt, sourceOffset: previous.sourceOffset };
  if (/^[+-]/.test(input.timeZone)) {
    const zoned = Temporal.PlainDateTime.from(input.localStart).toZonedDateTime(
      input.timeZone,
    );
    const delay = zoned.epochMilliseconds - now.getTime();
    if (delay <= 0 || delay > reminderHorizonDays * 86400000)
      throw new Error('INVALID_INPUT');
    return {
      dueAt: zoned.toInstant().toString({ smallestUnit: 'millisecond' }),
      sourceOffset: zoned.offset,
    };
  }
  const resolved = resolveEventTime({
    kind: 'timed',
    ...input,
    durationMinutes: 1,
  });
  if (resolved.kind !== 'timed') throw new Error('INVALID_INPUT');
  const delay = Date.parse(resolved.startAt) - now.getTime();
  if (
    !Number.isFinite(delay) ||
    delay <= 0 ||
    delay > reminderHorizonDays * 86400000
  )
    throw new Error('INVALID_INPUT');
  return {
    dueAt: resolved.startAt,
    sourceOffset: calendarDisplay(
      resolved.startAt,
      resolved.endAt,
      input.timeZone,
    ).startOffset,
  };
}
