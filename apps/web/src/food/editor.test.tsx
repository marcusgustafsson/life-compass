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
import { RecipeEditor } from './editor';
afterEach(cleanup);
it('edits structured rows, preserves the first row and saves normalized decimals and optional seasoning', async () => {
  const submit = vi.fn();
  render(<RecipeEditor save={submit} cancel={() => {}} />);
  const input = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  input('Receptnamn', 'Gröt');
  input('Gör så här', 'Koka\nServera');
  input('Ingrediens 1', 'Havregryn');
  input('Mängd 1', '0,5');
  fireEvent.click(screen.getByText('Spara recept'));
  await screen.findByRole('alert');
  expect(submit).not.toHaveBeenCalled();
  input('Enhet 1', 'dl');
  fireEvent.click(screen.getByText('Lägg till ingrediens'));
  input('Ingrediens 2', 'Salt');
  fireEvent.click(screen.getByLabelText('Valfri 2'));
  fireEvent.click(screen.getByText('Spara recept'));
  await waitFor(() => expect(submit).toHaveBeenCalledOnce());
  expect(submit.mock.calls[0]![0]).toMatchObject({
    title: 'Gröt',
    steps: ['Koka', 'Servera'],
    ingredients: [
      { name: 'Havregryn', quantity: '0.5', unit: 'dl' },
      { name: 'Salt', optional: true, quantity: null, unit: null },
    ],
  });
});
