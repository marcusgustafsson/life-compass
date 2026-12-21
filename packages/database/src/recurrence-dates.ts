import { Temporal } from '@js-temporal/polyfill';
import {
  recurrenceInput,
  recurrenceAnchor,
  taskTemplate,
  type RecurrenceInput,
  type TaskTemplate,
} from '@kompass/contracts/recurrence';
import { type EventInput, type EventTime } from '@kompass/contracts/calendar';
import { resolveEventTime } from './calendar-time';
type Skipped = {
  candidate: string;
  reason: 'missing_month_day' | 'nonexistent_time';
};
export type ExpandedSeries =
  | {
      kind: 'task';
      occurrences: {
        date: string;
        template: TaskTemplate;
        resolvedTime?: never;
      }[];
      skipped: Skipped[];
    }
  | {
      kind: 'event';
      occurrences: {
        date: string;
        template: EventInput;
        resolvedTime: EventTime;
      }[];
      skipped: Skipped[];
    };
export function expandSeries(value: RecurrenceInput): ExpandedSeries {
  const input = recurrenceInput.parse(value),
    anchor = Temporal.PlainDate.from(recurrenceAnchor(input));
  const dates: string[] = [],
    skipped: Skipped[] = [];
  for (let step = 0; ; step++) {
    if (input.rule.frequency === 'monthly') {
      const month = anchor
        .toPlainYearMonth()
        .add({ months: step * input.rule.interval });
      const candidate =
        month.toString() + '-' + String(anchor.day).padStart(2, '0');
      if (candidate > input.rule.until) break;
      try {
        dates.push(
          Temporal.PlainDate.from(
            { year: month.year, month: month.month, day: anchor.day },
            { overflow: 'reject' },
          ).toString(),
        );
      } catch {
        skipped.push({ candidate, reason: 'missing_month_day' });
      }
    } else {
      const date = anchor
        .add({
          days:
            step *
            input.rule.interval *
            (input.rule.frequency === 'weekly' ? 7 : 1),
        })
        .toString();
      if (date > input.rule.until) break;
      dates.push(date);
    }
  }
  if (input.kind === 'task') {
    const offset = input.template.dueDate
      ? anchor.until(Temporal.PlainDate.from(input.template.dueDate)).days
      : null;
    return {
      kind: 'task',
      skipped,
      occurrences: dates.map((date) => {
        const parsed = taskTemplate.safeParse({
          ...structuredClone(input.template),
          plannedDate: date,
          dueDate:
            offset === null
              ? null
              : Temporal.PlainDate.from(date).add({ days: offset }).toString(),
        });
        if (!parsed.success) throw new Error('INVALID_INPUT');
        return { date, template: parsed.data };
      }),
    };
  }
  const occurrences: Extract<ExpandedSeries, { kind: 'event' }>['occurrences'] =
    [];
  const original = input.template;
  const span =
    original.kind === 'all_day'
      ? anchor.until(Temporal.PlainDate.from(original.endDate)).days
      : 0;
  for (const date of dates) {
    const template: EventInput =
      original.kind === 'all_day'
        ? {
            ...structuredClone(original),
            startDate: date,
            endDate: Temporal.PlainDate.from(date)
              .add({ days: span })
              .toString(),
          }
        : {
            ...structuredClone(original),
            localStart: date + original.localStart.slice(10),
          };
    try {
      occurrences.push({
        date,
        template,
        resolvedTime: resolveEventTime(template),
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_LOCAL_TIME')
        skipped.push({ candidate: date, reason: 'nonexistent_time' });
      else if (
        error instanceof Error &&
        error.message === 'AMBIGUOUS_LOCAL_TIME'
      )
        throw error;
      else throw new Error('INVALID_INPUT', { cause: error });
    }
  }
  return {
    kind: 'event',
    occurrences,
    skipped: skipped.sort((a, b) => a.candidate.localeCompare(b.candidate)),
  };
}
