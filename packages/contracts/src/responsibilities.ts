import { z } from 'zod';
import { weekDate } from './weekly';
export const suggestions = [
  ['food', 'Matinköp', 1],
  ['winter', 'Barnens vinterkläder', 0],
  ['menu', 'Veckomeny', 1],
  ['sizes', 'Barnens klädstorlekar', 0],
  ['school', 'Förskoleinformation', 0],
  ['visits', 'Tandläkare och vårdbesök', 0],
  ['clothes', 'Säsongsanpassning av kläder', 0],
  ['meet', 'Utvecklingssamtal', 0],
  ['sport', 'Fritidsaktiviteter', 0],
  ['party', 'Barnkalas och födelsedagar', 0],
  ['break', 'Lov och ledigheter', 0],
  ['parent', 'Planering av föräldraledighet', 0],
  ['stock', 'Inventering av matvaror', 1],
  ['list', 'Inköpslistor', 1],
  ['goods', 'Förbrukningsvaror', 1],
  ['supplies', 'Hushållsartiklar', 1],
  ['bills', 'Räkningar', 2],
  ['subscriptions', 'Abonnemang', 2],
  ['insurance', 'Försäkringar', 2],
  ['save', 'Sparande', 2],
  ['invest', 'Investeringar', 2],
  ['budget', 'Budget', 2],
  ['tax', 'Deklaration', 2],
  ['loan', 'Bolån', 2],
  ['maintenance', 'Planering av underhåll', 3],
  ['renovate', 'Renoveringsbehov', 3],
  ['car', 'Bilservice', 3],
  ['inspect', 'Besiktning', 3],
  ['season', 'Säsongsförberedelser', 3],
  ['garden', 'Trädgårdsplanering', 3],
  ['holiday', 'Semesterplanering', 4],
  ['travel', 'Resebokningar', 4],
  ['passport', 'Pass och resehandlingar', 4],
  ['tradition', 'Högtider', 4],
  ['presents', 'Presenter', 4],
  ['friends', 'Sociala aktiviteter', 4],
  ['contact', 'Kontakt med släkt och vänner', 4],
  ['couple', 'Gemensam kvalitetstid', 4],
  ['family', 'Familjeaktiviteter', 4],
] as const;
const choice = z.union([z.uuid(), z.enum(['both', 'rotate', 'later', 'skip'])]);
const roles = z.strictObject({ owner: choice, plan: choice, do: choice });
const identifier = z.string().regex(/^[a-z][a-z0-9-]{0,49}$/);
const area = z.strictObject({
  id: identifier,
  name: z.string().trim().min(1).max(70),
  category: z.int().min(0).max(4),
  roles,
  minutes: z.int().min(0).max(10080).nullable(),
});
const areas = z.array(area).max(300);
const steps = z
  .array(
    z.strictObject({ source: area, today: roles, future: roles.optional() }),
  )
  .min(1)
  .max(300);
const draft = z.strictObject({ steps, index: z.int().min(0).max(300) });
const version = z.int().nonnegative();
export const boardSchema = z.strictObject({
  areas,
  draft: draft.nullable(),
  last: steps.nullable(),
  version,
});
const rating = z.int().min(1).max(5).optional();
export const answers = z.strictObject({
  total: rating,
  mental: rating,
  recovery: rating,
  alone: rating,
  help: rating,
  note: z.string().min(1).max(500).optional(),
  area: identifier.optional(),
});
const reflection = z.strictObject({
  week: weekDate,
  values: answers,
  shared: z.array(answers.keyof()).max(7),
  recipient: z.uuid().nullable(),
});
export const disclosures = z.array(
  z.strictObject({
    author: z.uuid(),
    week: weekDate,
    areaName: z.string().optional(),
    values: answers,
  }),
);
const expectedVersion = version;
export const householdChange = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('area'), expectedVersion, area }),
  z.strictObject({ kind: z.literal('pause'), expectedVersion, draft }),
  z.strictObject({ kind: z.literal('discard'), expectedVersion }),
  z.strictObject({ kind: z.literal('confirm'), expectedVersion, steps }),
  reflection.extend({ kind: z.literal('answer'), expectedVersion }),
]);
export const householdView = z.strictObject({
  week: weekDate,
  weeks: z.array(weekDate).length(4),
  timeZone: z.string(),
  board: boardSchema,
  members: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
  past: z.array(z.strictObject({ week: weekDate, areas })),
  own: z.array(reflection.extend({ version })),
  received: disclosures,
});
export type HouseholdView = z.infer<typeof householdView>;
export type HouseholdChange = z.infer<typeof householdChange>;
export type Board = z.infer<typeof boardSchema>;
