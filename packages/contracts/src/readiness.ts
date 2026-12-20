import { z } from 'zod';
export const readinessSchema = z.strictObject({
  status: z.enum(['ready', 'unavailable']),
});
export type Readiness = z.infer<typeof readinessSchema>;
export const readinessJsonSchema = z.toJSONSchema(readinessSchema, {
  target: 'draft-7',
});
