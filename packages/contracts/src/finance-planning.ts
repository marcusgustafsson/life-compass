import { z } from 'zod';
import {
  moneyInput,
  moneyValue,
  supportedCurrency,
  financeDate,
} from './finance';
export const financeMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine((value) => value >= '1900-01' && value <= '2200-12');
const base = z.strictObject({
  id: z.uuid().transform((value) => value.toLowerCase()),
  title: z.string().trim().min(1).max(80),
  note: z.string().max(2000),
  currency: supportedCurrency,
  amount: moneyInput,
});
const savingsFields = base.extend({
  startMonth: financeMonth,
  endMonth: financeMonth.nullable().default(null),
});
const validRange = (value: { startMonth: string; endMonth: string | null }) =>
  value.endMonth === null || value.endMonth >= value.startMonth;
export const savingsInput = savingsFields.refine(
  validRange,
  'End month precedes start',
);
export const savingsUpdate = savingsFields
  .extend({
    paused: z.boolean(),
    archived: z.boolean(),
    expectedVersion: z.number().int().positive(),
  })
  .refine(validRange, 'End month precedes start');
export const expenseInput = base.extend({ date: financeDate });
export const expenseUpdate = expenseInput.extend({
  completed: z.boolean(),
  archived: z.boolean(),
  expectedVersion: z.number().int().positive(),
});
const stored = {
  amount: moneyValue,
  workspaceId: z.uuid(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  archived: z.boolean(),
};
export const savingsDTO = savingsFields
  .extend({ ...stored, paused: z.boolean() })
  .refine(validRange, 'End month precedes start');
export const expenseDTO = expenseInput.extend({
  ...stored,
  completed: z.boolean(),
});
const totalValue = z.string().regex(/^(0|[1-9][0-9]{0,14})\.[0-9]{2}$/);
export const planningTotal = z.object({
  currency: supportedCurrency,
  monthlySavings: totalValue,
  plannedExpenses: totalValue,
  overdueExpenses: totalValue,
});
export const planningContext = z.object({
  today: financeDate,
  timeZone: z.string().min(1).max(80),
  month: financeMonth,
});
export const planningView = z.object({
  context: planningContext,
  savings: z.array(savingsDTO).max(100),
  expenses: z.array(expenseDTO).max(100),
  totals: z.array(planningTotal).max(3),
});
export const planningQuery = z.object({ month: financeMonth.optional() });
export const savingsArchivedView = z.object({
  items: z.array(savingsDTO).max(50),
  nextCursor: z.uuid().nullable(),
});
export const expensesArchivedView = z.object({
  items: z.array(expenseDTO).max(50),
  nextCursor: z.uuid().nullable(),
});
export type SavingsInput = z.infer<typeof savingsInput>;
export type SavingsUpdate = z.infer<typeof savingsUpdate>;
export type SavingsPlan = z.infer<typeof savingsDTO>;
export type ExpenseInput = z.infer<typeof expenseInput>;
export type ExpenseUpdate = z.infer<typeof expenseUpdate>;
export type PlannedExpense = z.infer<typeof expenseDTO>;
export type PlanningTotal = z.infer<typeof planningTotal>;
