// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { taskInput, taskSchema } from '@kompass/contracts/everyday';
import { Chore } from './chore';
it('keeps task navigation and labels the separate series link while showing its owner', () => {
  const task = taskSchema.parse({
    ...taskInput.parse({
      title: 'Diska',
      plannedDate: '2027-01-03',
      status: 'planned',
    }),
    id: crypto.randomUUID(),
    workspaceId: crypto.randomUUID(),
    seriesId: crypto.randomUUID(),
    assigneeId: crypto.randomUUID(),
    assigneeName: 'Alex',
    version: 1,
    archived: false,
    completedAt: null,
  });
  render(
    <MemoryRouter>
      <Chore task={task} />
    </MemoryRouter>,
  );
  const root = '/workspaces/' + task.workspaceId;
  expect(screen.getByRole('link', { name: 'Uppgift: Diska' })).toHaveAttribute(
    'href',
    root + '/tasks',
  );
  expect(
    screen.getByRole('link', { name: 'Till serien · Diska' }),
  ).toHaveAttribute('href', root + '/recurrence?series=' + task.seriesId);
  expect(screen.getByText('Alex')).toBeVisible();
});
