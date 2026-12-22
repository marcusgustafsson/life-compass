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

it('accepts zero, decimal or omitted weekly estimates without allowing invalid hours', () => {
  const attempt = (hours: string) =>
    exerciseInput.safeParse({
      ...draft,
      kind: 'time',
      entries: [{ title: 'Vila', hours }],
    }).success;
  for (const n of ['0', '168', '1,5', '2.25', ''])
    expect(attempt(n)).toBe(true);
  for (const n of ['-2', '169', '168.01', 'måndag', '1e2'])
    expect(attempt(n)).toBe(false);
});
it('keeps new notes private and publishes a future headline only with its selected horizon', () => {
  const entry = exerciseEntry.parse({
    title: 'Om 5 år',
    aspiration: 'Nära skogen',
    action: 'Hemligt steg',
    meaning: 'Privat',
  });
  expect(publishedResult('future', entry)).toBe('Om 5 år\nNära skogen');
  for (const kind of ['time', 'energy', 'ideal'] as const)
    expect(publishedResult(kind, entry)).toBe('Om 5 år');
});
