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
  input('Gemensamt inköpsnamn 1', 'Havregryn');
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
      {
        name: 'Havregryn',
        shoppingName: 'Havregryn',
        quantity: '0.5',
        unit: 'dl',
      },
      { name: 'Salt', optional: true, quantity: null, unit: null },
    ],
  });
});
it('discards the prior shopping identity when an ingredient is replaced', async () => {
  const submit = vi.fn();
  const row = {
    name: 'Mjöl',
    shoppingName: 'Vetemjöl',
    unit: 'g' as const,
    quantity: '100',
    category: 'Övrigt',
    optional: false,
    note: '',
    preparation: '',
  };
  render(
    <RecipeEditor
      initial={{
        id: crypto.randomUUID(),
        title: 'Kaka',
        description: '',
        source: '',
        prep: 0,
        cook: 0,
        servings: 4,
        tags: [],
        categories: [],
        steps: ['Blanda'],
        ingredients: [row, { ...row, name: 'Salt', shoppingName: 'Havssalt' }],
      }}
      save={submit}
      cancel={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText('Ingrediens 1'), {
    target: { value: 'Socker' },
  });
  fireEvent.click(screen.getByText('Spara recept'));
  await waitFor(() => expect(submit).toHaveBeenCalledOnce());
  expect(submit.mock.calls[0]![0].ingredients[0].shoppingName).toBeUndefined();
  expect(submit.mock.calls[0]![0].ingredients[1].shoppingName).toBe('Havssalt');
});
