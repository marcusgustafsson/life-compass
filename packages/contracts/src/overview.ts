import { z } from 'zod';
const base = z.object({
  id: z.uuid(),
  memberCount: z.number().int().positive(),
});
export const workspaceSummary = z.discriminatedUnion('kind', [
  base.extend({
    kind: z.literal('personal'),
    name: z.null(),
    role: z.literal('owner'),
    groupId: z.null(),
    memberCount: z.literal(1),
  }),
  base.extend({
    kind: z.literal('group'),
    name: z.string().min(1).max(80),
    role: z.enum(['owner', 'member']),
    groupId: z.uuid(),
  }),
]);
export const overviewSchema = z.object({
  workspaces: z.array(workspaceSummary),
});
export const overviewParams = z.object({ id: z.uuid() });
export type Overview = z.infer<typeof overviewSchema>;
export type WorkspaceSummary = z.infer<typeof workspaceSummary>;
