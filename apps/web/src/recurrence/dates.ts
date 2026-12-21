import { recurrenceAnchor, type Series } from '@kompass/contracts/recurrence';
import { addDays } from '../calendar/dates';
export const dayDistance = (from: string, to: string) =>
  (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000;
// Gregorian civil dates only: timezone resolution remains server-owned.
export function continuationDate(series: Series, minimum: string) {
  const anchor = recurrenceAnchor(series);
  if (anchor >= minimum) return anchor;
  if (series.rule.frequency !== 'monthly') {
    const step =
      series.rule.interval * (series.rule.frequency === 'weekly' ? 7 : 1);
    return addDays(
      anchor,
      Math.ceil(dayDistance(anchor, minimum) / step) * step,
    );
  }
  const [year, month, day] = anchor.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  for (
    let offset = series.rule.interval;
    offset <= 3612;
    offset += series.rule.interval
  ) {
    const candidate = new Date(Date.UTC(year, month - 1 + offset, day));
    if (candidate.getUTCDate() !== day) continue;
    const date = candidate.toISOString().slice(0, 10);
    if (date >= minimum) return date;
  }
  return minimum; // Native/server supported-date bounds reject an exhausted range.
}
