import { weeklyContext, weeklyView } from '@kompass/contracts/weekly';
import type { WorkspaceSummary } from '@kompass/contracts/overview';
import type { Task } from '@kompass/contracts/everyday';
import { api } from '../account/api';
import { selectorLabel } from '../workspace-navigation';
import { addDays, eventOnDay } from '../calendar/dates';

export async function readBoard(
  primary: string,
  workspaces: WorkspaceSummary[],
  signal: AbortSignal,
) {
  const root = (id: string) => '/api/workspaces/' + id + '/weekly/';
  const { currentWeek, asOf, timeZone } = await api(
    root(primary) + 'context',
    weeklyContext,
    undefined,
    signal,
  );
  // Compare the same Monday–Sunday dates. Events retain their workspace's display time.
  const weeks = await Promise.all(
    workspaces.map(async (w) => {
      const { plan, goals, schedule, guide } = await api(
        root(w.id) + currentWeek,
        weeklyView,
        undefined,
        signal,
      );
      const label = selectorLabel(w, workspaces);
      const source = { id: w.id, label, zone: schedule.timeZone };
      return {
        ...source,
        step: guide?.step,
        focus: plan?.focus.trim(),
        priorities: plan?.priorities.map(({ title }) => title) ?? [],
        recovery: plan?.recovery.trim(),
        count: goals.filter(
          (g) => !g.archived && !['completed', 'paused'].includes(g.status),
        ).length,
        tasks: schedule.tasks.filter((t) => t.workspaceId === w.id),
        events: schedule.events
          .filter((e) => !e.archived && e.workspaceId === w.id)
          .map((e) => ({
            source,
            title: e.title,
            id: e.id,
            days: schedule.days
              .filter((day) => eventOnDay(e, day))
              .map((day) => day.date),
            time:
              e.kind === 'timed'
                ? { start: e.display.localStart, end: e.display.localEnd }
                : null,
          })),
      };
    }),
  );
  const main = weeks.find((w) => w.id === primary)!;
  return {
    currentWeek,
    asOf,
    timeZone,
    step: main.step,
    focus: main.focus,
    recovery: main.recovery,
    sources: weeks.map(({ id, label, count, priorities }) => ({
      id,
      label,
      count,
      priorities,
    })),
    tasks: weeks.flatMap((w) => w.tasks),
    events: weeks.flatMap((w) => w.events),
  };
}
export type Board = Awaited<ReturnType<typeof readBoard>>;
export function updateWeek(board: Board, task: Task): Board {
  const previous = board.tasks.find((t) => t.id === task.id);
  if (previous && previous.version > task.version) return board;
  const tasks = board.tasks.filter((t) => t.id !== task.id);
  if (
    task.plannedDate &&
    task.plannedDate >= board.currentWeek &&
    task.plannedDate < addDays(board.currentWeek, 7)
  )
    tasks.push(task);
  return { ...board, tasks };
}
