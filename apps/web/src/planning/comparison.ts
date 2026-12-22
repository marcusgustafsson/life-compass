import type { SharedCopy } from '@kompass/contracts/planning';
export type Entry = SharedCopy['entries'][number];
export type Matches = Partial<Record<number, number>>;

// A position is meaningful only inside its immutable copy. Titles are display text.
export function pairEntries(left: Entry[], right: Entry[], matches: Matches) {
  const positions = Object.values(matches);
  return left.flatMap((entry, i) => {
    const j = matches[i];
    if (
      j === undefined ||
      !right[j] ||
      positions.filter((v) => v === j).length !== 1
    )
      return [];
    return [{ left: entry, right: right[j] }];
  });
}
export function conversation(left: Entry, right: Entry) {
  const topics: ('shared' | 'priorities' | 'gap')[] = [];
  const a = left.importance,
    b = right.importance;
  if (a !== undefined && b !== undefined) {
    if (a >= 8 && b >= 8) topics.push('shared');
    if (Math.abs(a - b) >= 3) topics.push('priorities');
  }
  if (
    [left, right].some(
      (e) =>
        e.importance !== undefined &&
        e.satisfaction !== undefined &&
        e.importance - e.satisfaction >= 3,
    )
  )
    topics.push('gap');
  return topics;
}
