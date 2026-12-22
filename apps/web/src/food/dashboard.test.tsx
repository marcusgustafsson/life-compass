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
import { QuickShopping } from './quick-shopping';

afterEach(cleanup);
const shopping = {
  total: 3,
  remaining: 1,
  assignee: 'Kim',
  plannedDate: '2026-12-29',
  former: false,
  items: [
    {
      id: 'pasta',
      name: 'Pasta',
      revision: 'today',
      amount: '200',
      unit: 'g' as const,
    },
  ],
};
function setup(save: () => Promise<void>) {
  render(
    <MemoryRouter>
      <QuickShopping shopping={shopping} save={save} href="/shopping" />
    </MemoryRouter>,
  );
}
it('shows responsibility, progress and rolls a failed check back against the original revision', async () => {
  let fail!: () => void;
  const save = vi.fn(
    () =>
      new Promise<void>((_, reject) => {
        fail = reject;
      }),
  );
  setup(save);
  expect(screen.getByText(/Kim/)).toBeVisible();
  expect(screen.getByRole('progressbar')).toHaveValue(2);
  const box = screen.getByRole('checkbox', { name: 'Pasta 200 g' });
  fireEvent.click(box);
  expect(box).toBeChecked();
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      action: 'mark',
      expected: 'today',
      id: 'pasta',
      status: 'purchased',
    }),
    expect.any(AbortSignal),
  );
  fail();
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(box).not.toBeChecked();
  expect(box).toBeEnabled();
});
it('keeps the typed item and idempotency key after a lost response and clears it on success', async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue(undefined);
  setup(save);
  const item = screen.getByLabelText('Vara');
  fireEvent.change(item, { target: { value: 'Kaffe' } });
  const add = screen.getByRole('button', { name: 'Lägg till' });
  fireEvent.click(add);
  await screen.findByRole('alert');
  expect(item).toHaveValue('Kaffe');
  fireEvent.click(add);
  await waitFor(() => expect(item).toHaveValue(''));
  expect(save.mock.calls[0]![0]).toMatchObject({
    action: 'add',
    item: { name: 'Kaffe' },
    requestId: expect.any(String),
  });
  expect(save.mock.calls[1]![0]).toEqual(save.mock.calls[0]![0]);
});
