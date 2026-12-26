import { weekDate } from './weekly';
import { calendarLocation } from './calendar';
import { z } from 'zod';
export const displayName = z.string().trim().min(1).max(80);
export const emailAddress = z
  .email()
  .max(254)
  .transform((v) => v.toLowerCase());
export const returnPath = z
  .string()
  .max(200)
  .regex(
    /^\/(?:food|(?:groups|overview)(?:\/[0-9a-f-]{36})?|join\/[A-Za-z0-9_-]{43}|workspaces\/[0-9a-f-]{36}\/(?:food(?:\/(?:week|shopping)(?:\/\d{4}-\d{2}-\d{2})?)?|compass|wheel|shared|dreams|goals|reminders|finance(?:\/(?:planning|scenarios))?|week(?:\/\d{4}-\d{2}-\d{2})?|recurrence(?:\?series=[0-9a-f-]{36})?|calendar(?:\?(?:date=\d{4}-\d{2}-\d{2}&view=(?:day|week|month)|view=(?:day|week|month)&date=\d{4}-\d{2}-\d{2}))?|projects(?:\/[0-9a-f-]{36})?|tasks(?:\?(?:project=[0-9a-f-]{36}(?:&goal=[0-9a-f-]{36})?|goal=[0-9a-f-]{36}(?:&project=[0-9a-f-]{36})?))?|(?:year|history)\/(?:19[0-9]{2}|20[0-9]{2}|21[0-9]{2}|2200)))$/,
  )
  .refine((path) => {
    const weekly = path.match(/\/(?:week|shopping)\/(.+)$/);
    if (weekly) return weekDate.safeParse(weekly[1]).success;
    if (!path.includes('?')) return true;
    const parameters = new URLSearchParams(path.split('?')[1]);
    if (path.split('?')[0]!.endsWith('/calendar'))
      return calendarLocation.safeParse(Object.fromEntries(parameters)).success;
    return [...parameters.values()].every(
      (value) => z.uuid().safeParse(value).success,
    );
  });
export const developmentAccountInput = z.strictObject({
  email: emailAddress.refine((v) => v.endsWith('.test')),
  displayName,
  returnTo: returnPath.optional(),
});
export const onboardingInput = z.strictObject({
  displayName: displayName.optional(),
});
export const groupInput = z.strictObject({ name: displayName });
export const invitationInput = z.strictObject({ email: emailAddress });
export const memberInput = z.strictObject({ userId: z.uuid() });
export const groupParams = z.object({ id: z.uuid() });
export const invitationParams = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
export const accountSchema = z.object({
  id: z.uuid(),
  email: emailAddress,
  displayName,
  onboarded: z.boolean(),
  personalWorkspaceId: z.uuid(),
});
export const sessionSchema = z.object({
  mode: z.enum(['disabled', 'development', 'cognito']),
  developmentOrigin: z.string().optional(),
  inviteOnly: z.boolean().optional(),
  inviteClientId: z.string().min(1).optional(),
  user: accountSchema.nullable(),
  csrfToken: z.string(),
});
export const groupSchema = z.object({
  id: z.uuid(),
  name: displayName,
  role: z.enum(['owner', 'member']),
  workspaceId: z.uuid(),
});
export const groupDetailSchema = groupSchema.extend({
  members: z.array(
    z.object({
      userId: z.uuid(),
      displayName,
      role: z.enum(['owner', 'member']),
    }),
  ),
});
export const invitationSchema = z.object({
  id: z.uuid(),
  email: emailAddress,
  status: z.enum(['pending', 'accepted', 'revoked']),
  expiresAt: z.iso.datetime(),
});
export const invitationPreviewSchema = z.object({
  groupId: z.uuid(),
  groupName: displayName,
  expiresAt: z.iso.datetime(),
});
export type Session = z.infer<typeof sessionSchema>;
export type Group = z.infer<typeof groupSchema>;
export type GroupDetail = z.infer<typeof groupDetailSchema>;
export type Invitation = z.infer<typeof invitationSchema>;

// Public fictional identity for the local-only demonstration setup.
export const developmentDemoAccount = {
  email: 'alex.demo@kompass.test',
  displayName: 'Alex Demo',
};
