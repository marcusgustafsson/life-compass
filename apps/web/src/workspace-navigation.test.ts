import { expect, it } from 'vitest';
import { switchWorkspace } from './workspace-navigation';

it('retains the calendar period but never carries entity IDs or private filters between workspaces', () => {
  const target = (path: string, search = '') =>
    switchWorkspace('/workspaces/previous/' + path, 'next', search);
  expect(target('calendar', '?date=2026-12-22&view=month')).toBe(
    '/workspaces/next/calendar?date=2026-12-22&view=month',
  );
  expect(target('calendar', '?view=week&date=invalid')).toBe(
    '/workspaces/next/calendar',
  );
  expect(target('projects/private-id')).toBe('/workspaces/next/projects');
  expect(target('tasks', '?goal=private')).toBe('/workspaces/next/tasks');
  expect(target('recurrence', '?series=private')).toBe(
    '/workspaces/next/recurrence',
  );
  expect(target('food/week/2026-12-21')).toBe(
    '/workspaces/next/food/week/2026-12-21',
  );
  expect(target('finance/scenarios')).toBe(
    '/workspaces/next/finance/scenarios',
  );
  expect(switchWorkspace('/workspaces/previous/compass', 'all', '')).toBe(
    '/overview',
  );
});
