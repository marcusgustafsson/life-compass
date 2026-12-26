import { it, expect } from 'vitest';
import { checkInCommand, moods, needs, latestView } from './check-ins';
const sample = {
  action: 'create',
  day: '2024-02-29',
  mood: 'good',
  energy: null,
  needs: [],
  note: '',
  share: null,
};
const id = '11111111-1111-4111-8111-111111111111';
it('allows all moods, multiple needs and optional values without converting absent energy to zero', () => {
  expect(moods).toHaveLength(5);
  expect(needs).toHaveLength(12);
  for (const mood of moods)
    expect(checkInCommand.parse({ ...sample, mood })).toEqual({
      ...sample,
      mood,
    });
  for (const energy of [1, 10])
    expect(checkInCommand.safeParse({ ...sample, energy, needs }).success).toBe(
      true,
    );
});
it('rejects invalid dates, ratings, duplicate needs, extra identity or partial audience', () => {
  for (const patch of [
    { day: '2025-02-29' },
    { mood: 'sad' },
    { energy: 0 },
    { energy: 11 },
    { energy: 1.5 },
    { needs: ['rest', 'rest'] },
    { needs: ['other'] },
    { ownerId: id },
    { share: { groupId: id } },
    { note: 'a'.repeat(2001) },
    { share: undefined },
  ])
    expect(checkInCommand.safeParse({ ...sample, ...patch }).success).toBe(
      false,
    );
});
it('requires versions for existing records, separate re-sharing and note-free summaries', () => {
  for (const action of ['revoke', 'delete', 'share', 'edit'])
    expect(checkInCommand.safeParse({ action, id }).success).toBe(false);
  expect(
    checkInCommand.safeParse({
      ...sample,
      action: 'edit',
      id,
      expectedVersion: 1,
      share: { groupId: id, recipientId: id },
    }).success,
  ).toBe(false);
  const own = { day: sample.day, mood: 'good', energy: null, needs: [] };
  expect(latestView.safeParse({ actorId: id, own, shared: [] }).success).toBe(
    true,
  );
  expect(
    latestView.safeParse({
      actorId: id,
      own: { ...own, note: 'secret' },
      shared: [],
    }).success,
  ).toBe(false);
});
