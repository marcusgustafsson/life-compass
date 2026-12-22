import { expect, it } from 'vitest';
import { returnPath } from './accounts';
it('preserves the scoped food destination at login without broadening arbitrary returns', () => {
  const path = '/workspaces/11111111-1111-4111-8111-111111111111/food';
  expect(returnPath.safeParse(path).success).toBe(true);
  expect(returnPath.safeParse('/food').success).toBe(true);
  expect(returnPath.safeParse(path + '?workspace=another').success).toBe(false);
});
import { recipeContent } from './food';
it('rejects malformed Unicode before it reaches PostgreSQL', () => {
  expect(recipeContent.shape.title.safeParse('\ud800').success).toBe(false);
});
it('accepts explicit HTTPS references without inferred hosts or credentials', () => {
  const source = recipeContent.shape.source;
  expect(source.safeParse('https://example.test/pasta').success).toBe(true);
  for (const link of [
    'https:example.test',
    'https:///example.test',
    'https://user@example.test',
    'https://@example.test',
  ])
    expect(source.safeParse(link).success).toBe(false);
});
it('accepts a deliberate shopping identity but rejects blank or oversized identities', () => {
  const row = {
    name: 'Lök',
    quantity: '1',
    unit: 'piece',
    category: 'Grönt',
    note: '',
    optional: false,
    preparation: '',
  };
  const ingredient = recipeContent.shape.ingredients.element;
  expect(
    ingredient.safeParse({ ...row, shoppingName: 'Gul lök' }).success,
  ).toBe(true);
  for (const shoppingName of [' ', 'a'.repeat(101)])
    expect(ingredient.safeParse({ ...row, shoppingName }).success).toBe(false);
});
it('allows only valid Monday meal plan returns across a year boundary', () => {
  const url = '/workspaces/11111111-1111-4111-8111-111111111111/food/week';
  expect(returnPath.safeParse(url).success).toBe(true);
  expect(returnPath.safeParse(url + '/2026-12-28').success).toBe(true);
  expect(returnPath.safeParse(url + '/2027-01-01').success).toBe(false);
});
it('preserves a shopping destination only for a valid week after sign in', () => {
  const path = '/workspaces/11111111-1111-4111-8111-111111111111/food/shopping';
  expect(returnPath.safeParse(path).success).toBe(true);
  expect(returnPath.safeParse(path + '/2026-12-28').success).toBe(true);
  expect(returnPath.safeParse(path + '/2027-01-01').success).toBe(false);
});
import { shoppingCommand } from './food';
it('accepts only a date, an assignee and a reviewed version for shopping responsibility', () => {
  const request = {
    action: 'assign',
    requestId: crypto.randomUUID(),
    assigneeId: crypto.randomUUID(),
    plannedDate: '2027-01-03',
    expectedVersion: null,
  };
  expect(shoppingCommand.safeParse(request).success).toBe(true);
  for (const extra of [
    { plannedDate: '2027-02-29' },
    { assigneeId: null },
    { expectedVersion: 0 },
    { expectedVersion: 2147483648 },
    { title: 'Injected' },
    { taskId: crypto.randomUUID() },
  ])
    expect(shoppingCommand.safeParse({ ...request, ...extra }).success).toBe(
      false,
    );
});
