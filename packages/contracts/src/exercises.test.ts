import { it, expect } from 'vitest';
import { exerciseInput, exerciseEntry, publishedResult } from './exercises';
const draft = {
  step: 1,
  kind: 'role',
  questions: [],
  entries: [],
  reflection: '',
  nextAction: '',
  complete: false,
  expectedVersion: 0,
};
it('can pause before choosing a role but cannot resume an empty details or review step', () => {
  expect(exerciseInput.safeParse(draft).success).toBe(true);
  expect(exerciseInput.safeParse({ ...draft, step: 2 }).success).toBe(false);
  expect(
    exerciseInput.safeParse({
      ...draft,
      kind: 'mission',
      entries: [{ title: '  ' }],
      step: 3,
    }).success,
  ).toBe(false);
});
it('publishes labels without practice notes, except for an explicitly chosen mission statement', () => {
  const entry = exerciseEntry.parse({
    title: 'Närvaro',
    meaning: 'Jag lyssnar.',
    today: 'Privat nuläge',
    action: 'Mitt steg',
    important: true,
  });
  expect(publishedResult('value', entry)).toBe('Närvaro');
  expect(publishedResult('role', entry)).toBe('Närvaro');
  expect(publishedResult('mission', entry)).toBe('Närvaro\nJag lyssnar.');
});
