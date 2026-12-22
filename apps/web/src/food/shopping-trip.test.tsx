// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ShoppingTrip } from './shopping-trip';
afterEach(cleanup);
const member = { id: crypto.randomUUID(), name: 'Alex' };
const task = {
  id: crypto.randomUUID(),
  version: 1,
  assigneeId: member.id,
  assigneeName: member.name,
  title: 'Handla mat',
  status: 'planned' as const,
  plannedDate: '2026-12-28',
  archived: false,
};
const props = {
  workspace: crypto.randomUUID(),
  assignees: [member],
  disabled: false,
  save: vi.fn().mockResolvedValue(false),
};
it('keeps unsaved dates after failed submission and resolves later task changes by deliberate reload', async () => {
  const view = (version: number) => (
    <MemoryRouter>
      <ShoppingTrip {...props} task={{ ...task, version }} />
    </MemoryRouter>
  );
  const ui = render(view(1));
  fireEvent.click(screen.getByText('Ändra inköp'));
  const date = () => screen.getByLabelText('Inköpsdatum');
  fireEvent.change(date(), { target: { value: '2027-01-01' } });
  fireEvent.click(screen.getByText('Spara inköp'));
  await waitFor(() =>
    expect(props.save).toHaveBeenCalledWith({
      action: 'assign',
      assigneeId: member.id,
      plannedDate: '2027-01-01',
      expectedVersion: 1,
    }),
  );
  expect(date()).toHaveValue('2027-01-01');
  ui.rerender(view(2));
  expect(screen.getByText('Spara inköp')).toBeDisabled();
  expect(date()).toHaveValue('2027-01-01');
  fireEvent.click(screen.getByText('Läs in senaste planeringen'));
  expect(date()).toHaveValue(task.plannedDate);
});
it('does not silently reassign departed users or reopen completed tasks', () => {
  const view = (status: 'planned' | 'completed') => (
    <MemoryRouter>
      <ShoppingTrip
        {...props}
        assignees={[{ id: crypto.randomUUID(), name: 'Kim' }]}
        task={{ ...task, status }}
      />
    </MemoryRouter>
  );
  const ui = render(view('planned'));
  fireEvent.click(screen.getByText('Ändra inköp'));
  expect(screen.getByText('Spara inköp')).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Välj en nuvarande medlem',
  );
  ui.rerender(view('completed'));
  expect(screen.queryByText('Spara inköp')).toBeNull();
  expect(screen.queryByText('Planera inköp')).toBeNull();
  expect(screen.getByRole('region', { name: 'Veckans inköp' })).toHaveFocus();
  ui.rerender(view('planned'));
  expect(screen.getByText('Ändra inköp')).toBeVisible();
  expect(screen.queryByText('Spara inköp')).toBeNull();
});
it('discards a draft after external closure and does not steal focus on reopening', () => {
  const view = (archived: boolean) => (
    <MemoryRouter>
      <input aria-label="Vara" />
      <ShoppingTrip {...props} task={{ ...task, archived }} />
    </MemoryRouter>
  );
  const ui = render(view(false));
  fireEvent.click(screen.getByText('Ändra inköp'));
  screen.getByLabelText('Vara').focus();
  ui.rerender(view(true));
  ui.rerender(view(false));
  expect(screen.getByLabelText('Vara')).toHaveFocus();
  expect(screen.queryByText('Spara inköp')).toBeNull();
});
