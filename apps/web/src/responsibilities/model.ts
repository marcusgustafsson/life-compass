import { examples } from './examples';
export const people = ['alex', 'marcus'] as const;
export type Person = string;
export const choices = [...people, 'both', 'rotate', 'later', 'skip'] as const;
export type Choice = string;
export const roles = ['owner', 'plan', 'do'] as const;
export type Role = (typeof roles)[number];
export type Metric = Role | 'time';
export type Roles = Record<Role, Choice>;
export type Area = {
  id: string;
  name: string;
  category: number;
  roles: Roles;
  minutes: number | null;
};
export const questions = [
  'total',
  'mental',
  'recovery',
  'alone',
  'help',
] as const;
export type Question = (typeof questions)[number];
export type Values = Partial<Record<Question, number | undefined>> & {
  note?: string | undefined;
  area?: string | undefined;
};
export type Answer = {
  recipient?: string | null;
  values: Values;
  shared: (keyof Values)[];
};
export type Journal = Record<Person, Answer[]>;

export const assign = (who: Choice): Roles => ({
  owner: who,
  plan: who,
  do: who,
});
export const divided = (r: Roles) => r.owner !== r.plan || r.plan !== r.do;
export function applyChanges(areas: Area[], updates: Area[]) {
  const map = new Map(updates.map((a) => [a.id, a]));
  return areas
    .map((a) => map.get(a.id) ?? a)
    .concat(updates.filter((a) => !areas.some((b) => a.id === b.id)));
}
export function distribution(areas: Area[], metric: Metric) {
  const key = metric === 'time' ? 'do' : metric;
  const applicable = areas.filter((a) => a.roles[key] !== 'skip');
  const missing =
    metric === 'time' ? applicable.filter((a) => a.minutes === null) : [];
  const special = ['both', 'rotate', 'later'];
  const people = [...new Set(applicable.map((a) => a.roles[key]))].filter(
    (id) => !special.includes(id),
  );
  const groups = [...people, ...special]
    .filter((w) => w !== 'skip')
    .map((who) => {
      const rows = applicable.filter(
        (a) => a.roles[key] === who && !missing.includes(a),
      );
      const value =
        metric === 'time'
          ? rows.reduce((sum, a) => sum + (a.minutes ?? 0), 0)
          : rows.length;
      return { who, rows, value };
    })
    .filter((g) => g.rows.length);
  return {
    groups,
    missing,
    total: groups.reduce((sum, g) => sum + g.value, 0),
  };
}
export function visible(answer?: Answer): Values {
  if (!answer) return {};
  return Object.fromEntries(
    answer.shared
      .filter((k) => answer.values[k] !== undefined)
      .map((k) => [k, answer.values[k]]),
  );
}
export function needsReview(v: Values) {
  return (v.total ?? 0) >= 4 || (v.mental ?? 0) >= 4;
}
export function initial() {
  const areas: Area[] = examples.map(
    ([id, name, category, who, minutes, plan, perform]) => ({
      id,
      name,
      category,
      minutes,
      roles: { owner: who, plan: plan ?? who, do: perform ?? who },
    }),
  );
  const past = [0, 1, 2].map((week) =>
    areas.map((a, i) =>
      i < 6 - week * 2
        ? {
            ...a,
            roles: assign(week === 0 ? 'alex' : week === 1 ? 'both' : 'marcus'),
            minutes: a.minutes === null ? null : a.minutes + 20,
          }
        : a,
    ),
  );
  const entry = (
    total: number,
    mental: number,
    recovery: number,
    alone: number,
    help: number,
  ): Answer => ({
    values: { total, mental, recovery, alone, help },
    shared: ['total', 'mental', 'recovery'],
  });
  const journal: Journal = {
    alex: [
      entry(3, 3, 4, 3, 2),
      entry(4, 4, 3, 3, 2),
      entry(4, 5, 2, 2, 4),
      { values: {}, shared: [] },
    ],
    marcus: [
      entry(2, 2, 3, 4, 1),
      entry(3, 3, 4, 3, 2),
      entry(3, 2, 4, 3, 3),
      {
        values: {
          total: 3,
          mental: 2,
          recovery: 4,
          alone: 3,
          help: 2,
          note: 'Kan vi planera veckans mat på söndag?',
        },
        shared: ['total', 'note'],
      },
    ],
  };
  return { areas, past, journal };
}
