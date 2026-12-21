import { z } from 'zod';
import {
  financeMonth,
  savingsDTO,
  type SavingsPlan,
} from '@kompass/contracts/finance-planning';
import { supportedCurrency } from '@kompass/contracts/finance';
import { cents, decimal } from './model';
type Currency = z.infer<typeof supportedCurrency>;
export type SavingsExclusion =
  'archived' | 'paused' | 'currency' | 'future' | 'ended';
export function savingsEligibility(
  row: SavingsPlan,
  month: string,
  currency: Currency,
): SavingsExclusion | undefined {
  if (row.archived) return 'archived';
  if (row.paused) return 'paused';
  if (row.currency !== currency) return 'currency';
  if (row.startMonth > month) return 'future';
  if (row.endMonth !== null && row.endMonth < month) return 'ended';
  return undefined;
}
export type SavingsPreview = {
  month: string;
  currency: Currency;
  amount: string;
  plans: Pick<
    SavingsPlan,
    'id' | 'title' | 'amount' | 'version' | 'startMonth' | 'endMonth'
  >[];
};
export function buildSavingsPreview(
  rows: SavingsPlan[],
  ids: string[],
  month: string,
  currency: Currency,
  workspace: string,
): SavingsPreview {
  financeMonth.parse(month);
  supportedCurrency.parse(currency);
  z.array(savingsDTO).max(100).parse(rows);
  if (
    rows.some((row) => row.workspaceId !== workspace) ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  )
    throw Error('INVALID_SELECTION');
  if (!ids.length) throw Error('EMPTY');
  if (new Set(ids).size !== ids.length) throw Error('INVALID_SELECTION');
  const plans = ids
    .slice()
    .sort()
    .map((id) => {
      const row = rows.find((r) => r.id === id);
      if (!row || savingsEligibility(row, month, currency))
        throw Error('INVALID_SELECTION');
      const { title, amount, version, startMonth, endMonth } = row;
      return { id, title, amount, version, startMonth, endMonth };
    });
  const total = plans.reduce((sum, row) => sum + cents(row.amount), 0n);
  if (total > 999999999999999n) throw Error('LIMIT');
  return { month, currency, amount: decimal(total), plans };
}
export function sameSavingsPreview(a: SavingsPreview, b: SavingsPreview) {
  return JSON.stringify(a) === JSON.stringify(b);
}
