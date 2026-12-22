// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, it, expect } from 'vitest';
import { Cooking } from './cooking';
afterEach(cleanup);
it('rechecks optional ingredients on portion changes and hides invalid amounts', () => {
  render(
    <Cooking
      recipe={{
        id: crypto.randomUUID(),
        workspaceId: crypto.randomUUID(),
        version: 1,
        archived: false,
        favorite: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        title: 'Soppa',
        description: '',
        source: '',
        prep: 0,
        cook: 10,
        categories: [],
        tags: [],
        servings: 3,
        steps: ['Rör om'],
        ingredients: [
          {
            name: 'Grädde',
            quantity: '1',
            unit: 'dl',
            category: 'Mejeri',
            optional: true,
            note: '',
            preparation: '',
          },
        ],
      }}
    />,
  );
  const input = screen.getByLabelText('Portioner');
  const check = () => screen.getByRole('checkbox', { name: /Grädde.*Valfri/ });
  fireEvent.click(check());
  expect(check()).toBeChecked();
  fireEvent.change(input, { target: { value: '2' } });
  expect(check()).not.toBeChecked();
  expect(screen.getByText('2/3 dl')).toBeVisible();
  fireEvent.change(input, { target: { value: '0' } });
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(input).toHaveAttribute('aria-invalid', 'true');
});
