import { z } from 'zod';
export const exerciseKind = z.enum(['mission', 'value', 'role']);
const note = z.string().max(1500);
export const exerciseEntry = z.object({
  title: z.string().trim().max(80),
  meaning: note.default(''),
  important: z.boolean().default(false),
  action: note.default(''),
  identity: note.default(''),
  today: note.default(''),
  progress: note.default(''),
});
const content = z.object({
  kind: exerciseKind,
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
export const exerciseShare = z.object({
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
});
export type ExerciseKind = z.infer<typeof exerciseKind>;
export type ExerciseEntry = z.infer<typeof exerciseEntry>;
export type ExerciseInput = z.infer<typeof exerciseInput>;
export type ExerciseSession = z.infer<typeof exerciseSession>;
export type ExerciseCopy = z.infer<typeof exerciseCopy>;
export type ExerciseShare = z.infer<typeof exerciseShare>;
export function publishedResult(kind: ExerciseKind, entry: ExerciseEntry) {
  return kind === 'mission' && entry.meaning
    ? entry.title + '\n' + entry.meaning
    : entry.title;
}
