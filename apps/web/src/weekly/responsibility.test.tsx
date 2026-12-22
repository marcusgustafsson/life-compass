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
import { taskInput } from '@kompass/contracts/everyday';
import { Responsibility } from './responsibility';
afterEach(cleanup);
const member = { id: crypto.randomUUID(), name: 'Sam' };
const task = {
  ...taskInput.parse({
    title: 'Handla',
    plannedDate: '2026-12-28',
    status: 'planned',
  }),
  id: crypto.randomUUID(),
  workspaceId: crypto.randomUUID(),
  assigneeName: null,
  archived: false,
  version: 4,
  completedAt: null,
};
it('keeps the reviewed version and prevents applying a draft to a changed task', () => {
  const save = vi.fn();
  const view = (version: number) => (
    <Responsibility
      task={{ ...task, version }}
      members={[member]}
      save={save}
    />
  );
  const ui = render(view(4));
  const select = screen.getByLabelText('Ansvarig för Handla');
  fireEvent.change(select, { target: { value: member.id } });
  ui.rerender(view(5));
  expect(screen.getByRole('alert')).toHaveTextContent('Uppgiften har ändrats');
  expect(screen.getByText('Spara ansvar')).toBeDisabled();
  expect(select).toHaveValue(member.id);
  fireEvent.click(screen.getByText('Läs in aktuell version'));
  expect(select).toHaveValue('');
});
it('does not silently clear a departed member and retries an explicit reassignment', async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue(undefined);
  render(
    <Responsibility
      task={{ ...task, assigneeId: crypto.randomUUID(), assigneeName: 'Kim' }}
      members={[member]}
      save={save}
    />,
  );
  expect(screen.getByText(/Kim.*Tidigare medlem/)).toBeInTheDocument();
  const submit = screen.getByText('Spara ansvar');
  expect(submit).toBeDisabled();
  const select = screen.getByLabelText('Ansvarig för Handla');
  fireEvent.change(select, { target: { value: member.id } });
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(select).toHaveValue(member.id);
  fireEvent.click(submit);
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent('Ansvaret är sparat'),
  );
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ version: 4, id: task.id }),
    member.id,
  );
});
it('clears the success message after another person updates the saved assignment', async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  const view = (version: number, assigneeId: string | null) => (
    <Responsibility
      task={{ ...task, version, assigneeId }}
      members={[member]}
      save={save}
    />
  );
  const ui = render(view(4, null));
  fireEvent.change(screen.getByLabelText('Ansvarig för Handla'), {
    target: { value: member.id },
  });
  fireEvent.click(screen.getByText('Spara ansvar'));
  await screen.findByRole('status');
  ui.rerender(view(5, member.id));
  expect(screen.getByRole('status')).toBeVisible();
  ui.rerender(view(6, null));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
