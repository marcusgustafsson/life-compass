import { z } from 'zod';
export const itemKind = z.enum([
  'area',
  'role',
  'mission',
  'value',
  'principle',
  'boundary',
  'vision',
  'more',
  'less',
]);
export const itemInput = z.object({
  kind: itemKind,
  title: z.string().trim().min(1).max(80),
  description: z.string().max(4000).default(''),
  desired: z.string().max(2000).default(''),
  principles: z.string().max(2000).default(''),
});
export const itemUpdate = itemInput.extend({
  archived: z.boolean(),
  expectedVersion: z.number().int().positive(),
});
export const compassItem = itemInput.extend({
  id: z.uuid(),
  workspaceId: z.uuid(),
  archived: z.boolean(),
  version: z.number().int().positive(),
});
export const compassSchema = z.object({ items: z.array(compassItem) });
export const workspaceParams = z.object({ id: z.uuid() });
export const itemParams = workspaceParams.extend({ itemId: z.uuid() });
export type CompassItem = z.infer<typeof compassItem>;
export type ItemInput = z.infer<typeof itemInput>;
export type ItemUpdate = z.infer<typeof itemUpdate>;
