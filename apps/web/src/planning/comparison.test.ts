import { it, expect } from 'vitest';
import { pairEntries, conversation } from './comparison';
const mine = [
  { areaTitle: 'Vila', importance: 9, satisfaction: 4 },
  { areaTitle: 'Familj', importance: 6 },
];
const theirs = [
  { areaTitle: 'Vila', importance: 3 },
  { areaTitle: 'Återhämtning', importance: 8 },
];
it('requires explicit unique pairings, including identical titles', () => {
  expect(pairEntries(mine, theirs, {})).toEqual([]);
  expect(pairEntries(mine, theirs, { 0: 1, 1: 0 })).toEqual([
    { left: mine[0], right: theirs[1] },
    { left: mine[1], right: theirs[0] },
  ]);
  expect(pairEntries(mine, theirs, { 0: 1, 1: 1 })).toEqual([]);
  expect(pairEntries(mine, theirs, { 0: 4 })).toEqual([]);
});
it('does not infer unshared ratings in conversation starters', () => {
  expect(
    conversation({ areaTitle: 'X', importance: 9 }, { areaTitle: 'Y' }),
  ).toEqual([]);
  expect(conversation(mine[0]!, theirs[1]!)).toEqual(['shared', 'gap']);
  expect(conversation(mine[0]!, theirs[0]!)).toEqual(['priorities', 'gap']);
});
