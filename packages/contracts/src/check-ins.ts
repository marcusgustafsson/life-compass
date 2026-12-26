import { z } from 'zod';
export const moods = ['heavy', 'struggling', 'okay', 'good', 'great'] as const;
export const needs = [
  'rest',
  'alone',
  'closeness',
  'family',
  'appreciation',
  'support',
  'routine',
  'movement',
  'joy',
  'anticipation',
  'conversation',
  'recovery',
] as const;
const audience = z.strictObject({ groupId: z.uuid(), recipientId: z.uuid() });
const perspective = z.strictObject({
  day: z.iso.date().refine((day) => day >= '1900-01-01'),
  mood: z.enum(moods),
  energy: z.int().min(1).max(10).nullable(),
  needs: z
    .array(z.enum(needs))
    .max(needs.length)
    .refine((values) => new Set(values).size === values.length),
});
const fields = perspective.extend({
  note: z
    .string()
    .max(2000)
    .refine((text) => !text.includes('\0')),
});
const version = z.int().positive().max(2147483647);
const existing = { id: z.uuid(), expectedVersion: version };
export const checkInCommand = z.discriminatedUnion('action', [
  fields.extend({ action: z.literal('create'), share: audience.nullable() }),
  fields.extend({ action: z.literal('edit'), ...existing }),
  z.strictObject({ action: z.literal('share'), ...existing, share: audience }),
  z.strictObject({ action: z.literal('revoke'), ...existing }),
  z.strictObject({ action: z.literal('delete'), ...existing }),
]);
export const checkInResult = z.strictObject({ id: z.uuid() });
export const journal = z.strictObject({
  actorId: z.uuid(),
  today: z.iso.date(),
  recipients: z.array(
    audience.extend({ groupName: z.string(), name: z.string() }),
  ),
  entries: z.array(
    fields.extend({ id: z.uuid(), version, share: audience.nullable() }),
  ),
});
export const latestView = z.strictObject({
  actorId: z.uuid(),
  own: perspective.nullable(),
  shared: z.array(
    perspective.extend({
      groupName: z.string(),
      name: z.string(),
      sent: z.boolean(),
    }),
  ),
});
export type CheckInCommand = z.infer<typeof checkInCommand>;
export type Journal = z.infer<typeof journal>;
export type Entry = Journal['entries'][number];
export type Perspective = z.infer<typeof perspective>;
export type Audience = z.infer<typeof audience>;
