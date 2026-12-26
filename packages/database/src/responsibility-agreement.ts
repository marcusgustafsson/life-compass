import { isDeepStrictEqual } from 'node:util';
import {
  suggestions,
  type HouseholdChange,
  type Board,
} from '@kompass/contracts/responsibilities';
type Roles = Board['areas'][number]['roles'];
export const fresh = (): Board => ({
  areas: suggestions.map(([id, name, category]) => ({
    id,
    name,
    category,
    roles: { owner: 'later', plan: 'later', do: 'later' },
    minutes: null,
  })),
  version: 0,
  draft: null,
  last: null,
});
export function currentRoles(roles: Roles, members: Set<string>): Roles {
  const active = (who: string) =>
    members.has(who) || ['both', 'rotate', 'later', 'skip'].includes(who)
      ? who
      : 'later';
  return {
    owner: active(roles.owner),
    plan: active(roles.plan),
    do: active(roles.do),
  };
}
export function changeAgreement(
  board: Board,
  change: Exclude<HouseholdChange, { kind: 'answer' }>,
  members: Set<string>,
): Board {
  if (board.version !== change.expectedVersion) throw Error('CONFLICT');
  const valid = (r: Roles) => isDeepStrictEqual(currentRoles(r, members), r);
  const next = { ...board, version: board.version + 1 };
  if (change.kind === 'discard') return { ...next, draft: null };
  if (change.kind === 'area') {
    const a = change.area;
    if (
      !valid(a.roles) ||
      (a.roles.do === 'skip' && a.minutes !== null) ||
      board.areas.some(
        (b) =>
          b.id !== a.id &&
          b.name.toLocaleLowerCase('sv') === a.name.toLocaleLowerCase('sv'),
      )
    )
      throw Error('INVALID_INPUT');
    const existing = board.areas.some((b) => b.id === a.id);
    if (
      !existing &&
      (board.areas.length >= 300 || a.id !== 'custom-' + board.areas.length)
    )
      throw Error('INVALID_INPUT');
    return {
      ...next,
      areas: existing
        ? board.areas.map((b) => (b.id === a.id ? a : b))
        : [...board.areas, a],
    };
  }
  const steps = change.kind === 'pause' ? change.draft.steps : change.steps;
  const decisions = new Map<string, Roles>();
  for (const step of steps) {
    const area = board.areas.find((a) => a.id === step.source.id);
    if (!area || !isDeepStrictEqual(area, step.source)) throw Error('CONFLICT');
    if (
      decisions.has(area.id) ||
      !valid(step.today) ||
      (step.future && !valid(step.future))
    )
      throw Error('INVALID_INPUT');
    decisions.set(area.id, step.future ?? step.today);
  }
  if (change.kind === 'pause') {
    if (change.draft.index > steps.length) throw Error('INVALID_INPUT');
    return { ...next, draft: change.draft };
  }
  return {
    ...next,
    draft: null,
    last: steps,
    areas: board.areas.map((a) => {
      const roles = decisions.get(a.id);
      return roles
        ? { ...a, roles, minutes: roles.do === 'skip' ? null : a.minutes }
        : a;
    }),
  };
}
