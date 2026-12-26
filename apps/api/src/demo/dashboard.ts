import {
  taskSchema,
  tasksRead,
} from '../../../../packages/contracts/src/everyday';
import { eventSchema } from '../../../../packages/contracts/src/calendar';
import {
  weeklyContext,
  weeklyView,
  weeklyPlanSchema,
} from '../../../../packages/contracts/src/weekly';
import type { DemoClient } from './client';
import { shift } from './dates';

// The normal seed may have finished weeks ago. Never replace a week the
// demo user has already planned, or reset the status of an existing task.
export async function seedDashboard(
  client: DemoClient,
  id: string,
  group: boolean,
) {
  const root = '/api/workspaces/' + id;
  const { currentWeek, asOf } = await client.get(
    root + '/weekly/context',
    weeklyContext,
  );
  const path = root + '/weekly/' + currentWeek;
  const { plan, schedule } = await client.get(path, weeklyView);
  if (!plan)
    await client.post(
      path,
      {
        expectedVersion: 0,
        focus: group
          ? 'Hitta tid för varandra'
          : 'Skapa utrymme för lugn och återhämtning',
        recovery: group
          ? 'Ät en lång middag tillsammans.'
          : 'Ta en promenad och lämna en kväll helt ledig.',
        reflection: '',
        priorities: [],
      },
      weeklyPlanSchema,
    );
  const { tasks } = await client.get(root + '/tasks', tasksRead);
  const examples = group
    ? ([
        [
          'Förbered utflykten',
          'Bestäm en mötesplats och ta med något varmt att dricka.',
        ],
        ['Välj en rätt till helgen', 'Fråga Sam vad vi ska laga tillsammans.'],
      ] as const)
    : ([
        ['Boka en ledig kväll', 'Lämna plats för läsning eller en promenad.'],
        [
          'Lämna tillbaka biblioteksböckerna',
          'Ta med böckerna på väg till lunch.',
        ],
        ['Planera nästa löprunda', 'Välj en kort slinga längs vattnet.'],
      ] as const);
  for (const [i, [title, description]] of examples.entries()) {
    if (tasks.some((t) => t.title === title || t.description === description))
      continue;
    await client.post(
      root + '/tasks',
      {
        title,
        description,
        plannedDate: i === 2 ? shift(currentWeek, 5) : asOf,
        status: !group && i === 1 ? 'completed' : 'planned',
        assigneeId: client.session.user!.id,
      },
      taskSchema,
    );
  }
  for (const [date, time, title, location] of group
    ? ([
        [asOf, '18:45', 'Middag och spelkväll', 'Hemma'],
        [shift(currentWeek, 6), '11:00', 'Söndagsutflykt', 'Naturreservatet'],
      ] as const)
    : ([
        [asOf, '12:15', 'Lunchpromenad', 'Strandpromenaden'],
        [shift(currentWeek, 4), '16:30', 'En stund med en bok', 'Biblioteket'],
      ] as const)) {
    const description = 'Veckans demo · ' + location;
    if (
      schedule.events.some(
        (e) => e.title === title || e.description === description,
      )
    )
      continue;
    await client.post(
      root + '/calendar/events',
      {
        kind: 'timed',
        title,
        description,
        location,
        category: 'activity',
        participantIds: [client.session.user!.id],
        localStart: date + 'T' + time,
        timeZone: schedule.timeZone,
        durationMinutes: 45,
        disambiguation: 'reject',
      },
      eventSchema,
    );
  }
}
