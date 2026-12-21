import { it, expect } from 'vitest';
import { reminderTransitionDates } from '../../../e2e/reminder-dates';
import { resolveReminderTime } from './reminder-time';
it('selects gap and repeated-hour browser fixtures inside the horizon even across a 371-day annual interval', () => {
  const now = new Date('2029-03-25T03:00:00Z');
  const { gap, fold } = reminderTransitionDates(now);
  expect(Date.parse(gap.localStart + 'Z') - now.getTime()).toBeLessThan(
    365 * 86400000,
  );
  expect(() =>
    resolveReminderTime({ ...gap, disambiguation: 'reject' }, now),
  ).toThrow('INVALID_LOCAL_TIME');
  expect(() =>
    resolveReminderTime({ ...fold, disambiguation: 'reject' }, now),
  ).toThrow('AMBIGUOUS_LOCAL_TIME');
  const first = resolveReminderTime(
    { ...fold, disambiguation: 'earlier' },
    now,
  );
  const second = resolveReminderTime({ ...fold, disambiguation: 'later' }, now);
  expect(Date.parse(second.dueAt) - Date.parse(first.dueAt)).toBe(3600000);
});
