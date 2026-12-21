import { z } from 'zod';
import { goalSchema } from './annual';
export const supportedCurrency = z.enum(['SEK', 'EUR', 'USD']);
export const moneyInput = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,12})(\.[0-9]{1,2})?$/)
  .transform((value) => {
    const [whole, fraction = ''] = value.split('.');
    return whole + '.' + fraction.padEnd(2, '0');
  });
export const moneyValue = z.string().regex(/^(0|[1-9][0-9]{0,12})\.[0-9]{2}$/);
const totalValue = z.string().regex(/^-?(0|[1-9][0-9]{0,14})\.[0-9]{2}$/);
const uuid = z.uuid().transform((value) => value.toLowerCase());
export const accountInput = z.strictObject({
  id: uuid,
  kind: z.enum(['asset', 'liability']),
  title: z.string().trim().min(1).max(80),
  note: z.string().max(2000),
  currency: supportedCurrency,
  amount: moneyInput,
});
export const accountUpdate = accountInput.extend({
  archived: z.boolean(),
  expectedVersion: z.number().int().positive(),
});
export const accountDTO = accountInput.extend({
  amount: moneyValue,
  workspaceId: z.uuid(),
  archived: z.boolean(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
});
export const currencyTotal = z.object({
  currency: supportedCurrency,
  assets: totalValue,
  liabilities: totalValue,
  net: totalValue,
});
export const financeContext = z.object({
  asOf: z.iso.date(),
  timeZone: z.string().min(1).max(80),
});
export const balanceView = z.object({
  accounts: z.array(accountDTO).max(100),
  totals: z.array(currencyTotal).max(3),
  financialGoals: z.array(goalSchema),
});
export const archivedQuery = z.object({ before: uuid.optional() });
export const archivedView = z.object({
  items: z.array(accountDTO).max(50),
  nextCursor: z.uuid().nullable(),
});
export type AccountInput = z.infer<typeof accountInput>;
export type AccountUpdate = z.infer<typeof accountUpdate>;
export type FinanceAccount = z.infer<typeof accountDTO>;
export type CurrencyTotal = z.infer<typeof currencyTotal>;
