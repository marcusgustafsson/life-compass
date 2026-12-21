import { z } from 'zod';
import { moneyInput, moneyValue, supportedCurrency } from './finance';
export const capitalAssumptions = z.strictObject({
  start: moneyInput,
  monthly: moneyInput,
  currency: supportedCurrency,
  years: z.number().int().min(1).max(50),
  rateA: z.number().int().min(-5000).max(5000),
  rateB: z.number().int().min(-5000).max(5000),
  inflation: z.number().int().min(0).max(2000),
});
export const savedScenarioInput = z.strictObject({
  id: z.uuid().transform((v) => v.toLowerCase()),
  title: z.string().trim().min(1).max(80),
  note: z.string().max(2000),
  modelVersion: z.literal(1),
  assumptions: capitalAssumptions,
});
export const savedScenarioUpdate = savedScenarioInput.extend({
  expectedVersion: z.number().int().positive(),
  archived: z.boolean(),
});
export const savedScenarioDTO = savedScenarioInput.extend({
  assumptions: capitalAssumptions.extend({
    start: moneyValue,
    monthly: moneyValue,
  }),
  workspaceId: z.uuid(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  archived: z.boolean(),
});
export const savedScenariosView = z.object({
  items: z.array(savedScenarioDTO).max(100),
});
export const archivedScenariosView = z.object({
  items: z.array(savedScenarioDTO).max(50),
  nextCursor: z.uuid().nullable(),
});
export type CapitalAssumptions = z.infer<typeof capitalAssumptions>;
export type SavedScenario = z.infer<typeof savedScenarioDTO>;
export type SavedScenarioInput = z.infer<typeof savedScenarioInput>;
export type SavedScenarioUpdate = z.infer<typeof savedScenarioUpdate>;
