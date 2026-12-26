import { z } from 'zod';
const fields = {
  title: z.string().trim().min(1).max(80),
  motivation: z.string().max(2000),
  goalId: z.uuid().nullable(),
  savingsId: z.uuid().nullable(),
};
const version = z.number().int().positive();
export const dreamInput = z.strictObject({ ...fields, id: z.uuid() });
export const dreamUpdate = z.strictObject({
  ...fields,
  expectedVersion: version,
  archived: z.boolean(),
});
export const conversion = z.strictObject({ expectedVersion: version });
export const dream = dreamInput.extend({ version, archived: z.boolean() });
const options = z.array(
  z.strictObject({ id: z.uuid(), title: z.string(), archived: z.boolean() }),
);
export const dreamView = z.strictObject({
  dreams: z.array(dream),
  goals: options,
  savings: options,
  visions: z.array(z.string()),
});
export const ideas = z.array(
  z.strictObject({
    kind: z.enum(['wheel', 'dream', 'vision']),
    text: z.string(),
    context: z.string().nullable(),
    goalId: z.uuid().nullable(),
  }),
);
const optionalText = z.string().nullable();
export const reflectionKind = z.enum([
  'weekly',
  'agreement',
  'monthly',
  'quarterly',
  'annual',
]);
export const timeline = z.array(
  z.strictObject({
    kind: reflectionKind,
    start: z.iso.date(),
    end: z.iso.date(),
    recordedAt: z.iso.datetime(),
    revision: version.nullable(),
    theme: optionalText,
    priorities: optionalText,
    quarter: optionalText,
    conclusion: optionalText,
    nextSteps: optionalText,
    needs: optionalText,
    together: optionalText,
  }),
);
export type Dream = z.infer<typeof dream>;
export type DreamInput = z.infer<typeof dreamInput>;
export type DreamUpdate = z.infer<typeof dreamUpdate>;
export type Idea = z.infer<typeof ideas>[number];
export type Reflection = z.infer<typeof timeline>[number];
