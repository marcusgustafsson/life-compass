import { Link } from 'react-router';
import type { FamilyOccasion } from '@kompass/contracts/annual';
import { calendarPath } from '../calendar/dates';
import { family as m } from './messages';
import { styles } from '../planning/shared';

export function inMonth(events: FamilyOccasion[], year: number, month: number) {
  const key = year + '-' + String(month).padStart(2, '0');
  return events.filter(
    (e) => e.startDate.slice(0, 7) <= key && e.lastDate.slice(0, 7) >= key,
  );
}
export function dates(event: Pick<FamilyOccasion, 'startDate' | 'lastDate'>) {
  const label = new Intl.DateTimeFormat('sv-SE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return label.formatRange(new Date(event.startDate), new Date(event.lastDate));
}
export function FamilyDates({
  id,
  events,
  title = m.year,
}: {
  id: string;
  events: FamilyOccasion[];
  title?: string;
}) {
  if (!events.length) return null;
  return (
    <section aria-label={title} className={styles.card}>
      <h3>{title}</h3>
      <ul>
        {events.map((e) => (
          <li key={e.eventId}>
            {dates(e)} ·{' '}
            <Link to={calendarPath(id, e.startDate, 'day')}>{e.title}</Link> ·{' '}
            {m.kinds[e.kind]}
          </li>
        ))}
      </ul>
      <Link to={'/workspaces/' + id + '/family'}>{m.title}</Link>
    </section>
  );
}
