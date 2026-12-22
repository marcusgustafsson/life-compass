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
import { GroceryForm } from './grocery-form';
afterEach(cleanup);
it('preserves invalid input and normalizes typed decimal amounts for grocery entry', async () => {
  const save = vi.fn().mockResolvedValue(false);
  render(<GroceryForm disabled={false} save={save} cancel={() => {}} />);
  const input = (key: string, value: string) =>
    fireEvent.change(screen.getByLabelText(key), { target: { value } });
  input('Vara', 'Mjölk');
  input('Mängd', '1,5');
  fireEvent.click(screen.getByText('Lägg till'));
  await screen.findByRole('alert');
  expect(save).not.toHaveBeenCalled();
  input('Enhet', 'l');
  fireEvent.click(screen.getByText('Lägg till'));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith({
      name: 'Mjölk',
      quantity: '1.5',
      unit: 'l',
      category: 'Övrigt',
    }),
  );
  expect(screen.getByLabelText('Vara')).toHaveValue('Mjölk');
});
