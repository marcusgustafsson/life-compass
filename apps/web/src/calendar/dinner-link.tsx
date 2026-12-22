import { Link } from 'react-router';
import type { CalendarView } from '@kompass/contracts/calendar';
import { normalizeWeek } from '@kompass/contracts/weekly';
import { mealTitle } from '../food/meal-messages';
import { dm } from '../food/dashboard-messages';

export function DinnerLink({
  id,
  dinner,
}: {
  id: string;
  dinner: NonNullable<CalendarView['dinners']>[number];
}) {
  const title = dm.dinner(mealTitle(dinner));
  return (
    <Link
      data-tone="dinner"
      title={title}
      to={'/workspaces/' + id + '/food/week/' + normalizeWeek(dinner.date)}
    >
      {title}
    </Link>
  );
}
