import { expect, it, vi } from 'vitest';
import { readBoard } from './board-data';

vi.mock('../account/api', () => ({
  api: async (url: string) =>
    url.endsWith('context')
      ? {
          currentWeek: '2026-12-21',
          asOf: '2026-12-23',
          timeZone: 'Europe/Stockholm',
        }
      : {
          plan: {
            focus: '',
            recovery: '',
            reflection: 'Private journal',
            priorities: [
              { title: 'Walk', why: 'Private reason', id: 'internal' },
            ],
          },
          contributions: [{ body: 'Private contribution' }],
          goals: [],
          schedule: { timeZone: 'Europe/Stockholm', tasks: [], events: [] },
        },
}));

it('keeps only ordered priority titles in each source of the overview cache', async () => {
  const board = await readBoard(
    'me',
    [
      {
        id: 'me',
        kind: 'personal',
        role: 'owner',
        name: null,
        groupId: null,
        memberCount: 1,
      },
      {
        id: 'home',
        kind: 'group',
        role: 'member',
        name: 'Hemma',
        groupId: 'g',
        memberCount: 2,
      },
    ],
    new AbortController().signal,
  );
  expect(board.sources).toEqual([
    { id: 'me', label: 'Mitt liv', count: 0, priorities: ['Walk'] },
    { id: 'home', label: 'Hemma', count: 0, priorities: ['Walk'] },
  ]);
  expect(JSON.stringify(board)).not.toMatch(/Private|internal/);
});
