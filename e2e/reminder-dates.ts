import { resolveEventTime } from '../packages/database/src/calendar-time';
type Transition = { timeZone: string; localStart: string };
// Both hemispheres keep each fixture inside the product's 366-day horizon,
// including years whose same annual transition is 371 days away.
export function reminderTransitionDates(now: Date) {
  let gap: Transition | undefined, fold: Transition | undefined;
  for (let day = 2; day <= 365 && (!gap || !fold); day++) {
    const localStart =
      new Date(now.getTime() + day * 86400000).toISOString().slice(0, 10) +
      'T02:30';
    for (const timeZone of ['Europe/Stockholm', 'Australia/Sydney']) {
      try {
        resolveEventTime({
          kind: 'timed',
          localStart,
          timeZone,
          durationMinutes: 1,
          disambiguation: 'reject',
        });
      } catch (error) {
        if (error instanceof Error && error.message === 'INVALID_LOCAL_TIME')
          gap ??= { localStart, timeZone };
        if (error instanceof Error && error.message === 'AMBIGUOUS_LOCAL_TIME')
          fold ??= { localStart, timeZone };
      }
    }
  }
  if (!gap || !fold) throw new Error('No bounded reminder transition fixture');
  return { gap, fold };
}
