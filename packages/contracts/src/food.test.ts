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
