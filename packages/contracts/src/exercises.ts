import { z } from 'zod';
export const classicKind = z.enum([
  'mission',
  'value',
  'role',
  'time',
  'energy',
  'ideal',
  'future',
]);
export type ClassicKind = z.infer<typeof classicKind>;
export const reflectionKind = z.enum([
  'needs',
  'parenting',
  'load',
  'balance',
  'annual',
  'relationship',
]);
export type ReflectionKind = z.infer<typeof reflectionKind>;
export const exerciseKind = z.enum([
  ...classicKind.options,
  ...reflectionKind.options,
]);
export const isReflection = (kind: ExerciseKind): kind is ReflectionKind =>
  reflectionKind.safeParse(kind).success;
// Keys and order are immutable within a definition version. Original positional missions predate this field.
export const definitions = {
  1: {
    needs: ['safety', 'support', 'request'],
    parenting: ['childhood', 'values', 'example'],
    load: ['notice', 'remember', 'ease'],
    balance: ['more', 'less', 'space'],
    annual: ['meaning', 'change', 'carry'],
    relationship: [
      'communication',
      'closeness',
      'trust',
      'appreciation',
      'time',
      'teamwork',
      'relief',
      'experiences',
    ],
  },
} as const satisfies Record<number, Record<ReflectionKind, readonly string[]>>;
const rating = z.number().int().min(1).max(10);
const note = z.string().max(1500);
const wheelReference = z.object({
  assessmentId: z.uuid(),
  areaId: z.uuid(),
  assessedOn: z.iso.date(),
  importance: z.number().int().min(1).max(10).nullable(),
});
const timeArea = wheelReference.extend({ title: z.string() });
export type TimeArea = z.infer<typeof timeArea>;
export const weeklyHours = z
  .string()
  .refine(
    (v) =>
      v === '' ||
      (/^\d{1,3}([.,]\d{1,2})?$/.test(v) && Number(v.replace(',', '.')) <= 168),
  );
export const aspirations = z.array(
  z.object({ title: z.string(), aspiration: z.string() }),
);
export const exerciseEntry = z.object({
  title: z.string().trim().max(80),
  rating: rating.optional(),
  meaning: note.default(''),
  important: z.boolean().default(false),
  action: note.default(''),
  identity: note.default(''),
  today: note.default(''),
  progress: note.default(''),
  hours: weeklyHours.optional(),
  idealHours: weeklyHours.optional(),
  wheel: wheelReference.optional(),
  aspiration: z.string().trim().max(80).optional(),
  family: note.optional(),
  relationships: note.optional(),
  work: note.optional(),
  rest: note.optional(),
  location: note.optional(),
  finances: note.optional(),
  experiences: note.optional(),
  more: note.optional(),
  less: note.optional(),
  effect: z.enum(['gain', 'drain', 'mixed']).optional(),
});
const content = z.object({
  kind: exerciseKind,
  definitionVersion: z.literal(1).optional(),
  step: z.number().int().min(1).max(3),
  questions: z.array(note).max(5),
  entries: z.array(exerciseEntry).max(12),
  reflection: note,
  nextAction: note,
});
export const exerciseInput = content
  .extend({
    id: z.uuid().optional(),
    expectedVersion: z.number().int().min(0),
    complete: z.boolean(),
  })
  .refine((row) => {
    if ((row.expectedVersion === 0) !== (row.id === undefined)) return false;
    if (row.complete && row.step !== 3) return false;
    if (row.step > 1 && !row.entries.length) return false;
    if (row.step === 3 && row.entries.some((e) => !e.title)) return false;
    if (
      row.kind !== 'time' &&
      row.entries.some(
        (e) => e.wheel || e.hours !== undefined || e.idealHours !== undefined,
      )
    )
      return false;
    if (isReflection(row.kind)) {
      if (
        !row.definitionVersion ||
        row.questions.length > (row.kind === 'relationship' ? 3 : 0)
      )
        return false;
      const keys = definitions[row.definitionVersion][row.kind];
      if (
        row.entries.length !== keys.length ||
        row.entries.some((e, i) => e.title !== keys[i])
      )
        return false;
      return (
        !row.complete ||
        !!(
          row.entries.some((e) => e.rating !== undefined || e.meaning.trim()) ||
          row.questions.some((answer) => answer.trim()) ||
          row.reflection.trim() ||
          row.nextAction.trim()
        )
      );
    }
    if (row.entries.some((e) => e.rating !== undefined)) return false;
    if (row.kind === 'mission') return row.entries.length === 1;
    const names = row.entries.map((e) => e.title.toLocaleLowerCase('sv-SE'));
    return (
      !row.questions.length &&
      !names.includes('') &&
      new Set(names).size === names.length
    );
  });
export const exerciseSession = content.extend({
  id: z.uuid(),
  version: z.number().int().positive(),
  completedAt: z.iso.datetime().nullable(),
});
export const exerciseShare = z.strictObject({
  destinationWorkspaceId: z.uuid(),
  expectedAuthorName: z.string().min(1).max(80),
  indexes: z
    .array(z.number().int().min(0).max(11))
    .min(1)
    .max(12)
    .refine((a) => new Set(a).size === a.length),
});
export const exerciseCopy = z.object({
  id: z.uuid(),
  kind: exerciseKind,
  results: z.array(z.string()),
  authorName: z.string(),
  destinationName: z.string(),
  publishedAt: z.iso.datetime(),
});
export const exerciseList = z.object({
  sessions: z.array(exerciseSession),
  copies: z.array(exerciseCopy),
  timeAreas: z.array(timeArea),
});
export type ExerciseKind = z.infer<typeof exerciseKind>;
export type ExerciseEntry = z.infer<typeof exerciseEntry>;
export type ExerciseInput = z.infer<typeof exerciseInput>;
export type ExerciseSession = z.infer<typeof exerciseSession>;
export type ExerciseCopy = z.infer<typeof exerciseCopy>;
export type ExerciseShare = z.infer<typeof exerciseShare>;
export function publishedResult(kind: ExerciseKind, entry: ExerciseEntry) {
  if (kind === 'future' && entry.aspiration)
    return entry.title + '\n' + entry.aspiration;
  return kind === 'mission' && entry.meaning
    ? entry.title + '\n' + entry.meaning
    : entry.title;
}

export const conversationKeys = { 1: ['thanks', 'wishes', 'date'] } as const;
const selectedField = z.strictObject({
  key: z.string().min(1).max(40),
  field: z.enum(['rating', 'text']),
});
export const directExerciseInput = z.strictObject({
  destinationWorkspaceId: z.uuid(),
  recipientId: z.uuid(),
  expectedRecipientName: z.string().min(1).max(80),
  expectedAuthorName: z.string().min(1).max(80),
  fields: z
    .array(selectedField)
    .min(1)
    .max(19)
    .refine(
      (rows) =>
        new Set(rows.map((r) => r.key + ':' + r.field)).size === rows.length,
    ),
});
export type DirectExerciseInput = z.infer<typeof directExerciseInput>;
export const directExercise = z.object({
  id: z.uuid(),
  authorId: z.uuid(),
  recipientId: z.uuid(),
  authorName: z.string(),
  recipientName: z.string(),
  destinationName: z.string(),
  publishedAt: z.iso.datetime(),
  kind: reflectionKind,
  definitionVersion: z.literal(1),
  fields: z.array(selectedField.extend({ value: z.union([rating, note]) })),
});
export type DirectExercise = z.infer<typeof directExercise>;
export const directExercises = z.object({ copies: z.array(directExercise) });
export function availableAnswers(saved: ExerciseSession) {
  if (
    !isReflection(saved.kind) ||
    !saved.completedAt ||
    !saved.definitionVersion
  )
    throw new Error('INVALID_INPUT');
  const answers: DirectExercise['fields'] = [];
  const version = saved.definitionVersion;
  for (const key of definitions[version][saved.kind]) {
    const entry = saved.entries.find((e) => e.title === key);
    if (entry?.rating)
      answers.push({ key, field: 'rating', value: entry.rating });
    if (entry?.meaning.trim())
      answers.push({ key, field: 'text', value: entry.meaning });
  }
  if (saved.kind === 'relationship')
    conversationKeys[version].forEach((key, i) => {
      const value = saved.questions[i];
      if (value?.trim()) answers.push({ key, field: 'text', value });
    });
  return answers;
}
export function projectAnswers(
  saved: ExerciseSession,
  fields: DirectExerciseInput['fields'],
) {
  const available = availableAnswers(saved);
  return fields.map(({ key, field }) => {
    const result = available.find(
      (row) => row.key === key && row.field === field,
    );
    if (!result) throw new Error('INVALID_INPUT');
    return result;
  });
}
