import { financeDate, supportedCurrency } from '@kompass/contracts/finance';
import {
  financeMonth,
  type SavingsPlan,
  type PlannedExpense,
  type PlanningTotal,
} from '@kompass/contracts/finance-planning';
import { parseMinor, formatMinor } from './finance-money';
type SavingsSource = Pick<
  SavingsPlan,
  'currency' | 'amount' | 'startMonth' | 'endMonth' | 'paused' | 'archived'
>;
type ExpenseSource = Pick<
  PlannedExpense,
  'currency' | 'amount' | 'date' | 'completed' | 'archived'
>;
export function projectFinancePlanning(
  today: string,
  month: string,
  savings: SavingsSource[],
  expenses: ExpenseSource[],
): PlanningTotal[] {
  financeDate.parse(today);
  financeMonth.parse(month);
  if (savings.length > 100 || expenses.length > 100)
    throw new Error('RANGE_TOO_LARGE');
  const sums = new Map<
    string,
    { monthlySavings: bigint; plannedExpenses: bigint; overdueExpenses: bigint }
  >();
  const totalFor = (value: string) => {
    const currency = supportedCurrency.parse(value);
    let total = sums.get(currency);
    if (!total) {
      total = { monthlySavings: 0n, plannedExpenses: 0n, overdueExpenses: 0n };
      sums.set(currency, total);
    }
    return total;
  };
  for (const row of savings) {
    if (row.archived) continue;
    const total = totalFor(row.currency),
      amount = parseMinor(row.amount);
    financeMonth.parse(row.startMonth);
    if (row.endMonth !== null) {
      financeMonth.parse(row.endMonth);
      if (row.endMonth < row.startMonth) throw new Error('INVALID_INPUT');
    }
    if (
      !row.paused &&
      row.startMonth <= month &&
      (row.endMonth === null || month <= row.endMonth)
    )
      total.monthlySavings += amount;
  }
  for (const row of expenses) {
    if (row.archived) continue;
    const total = totalFor(row.currency),
      amount = parseMinor(row.amount);
    financeDate.parse(row.date);
    if (!row.completed) {
      if (row.date.slice(0, 7) === month) total.plannedExpenses += amount;
      if (row.date < today) total.overdueExpenses += amount;
    }
  }
  return supportedCurrency.options.flatMap((currency) => {
    const total = sums.get(currency);
    return total
      ? [
          {
            currency,
            monthlySavings: formatMinor(total.monthlySavings),
            plannedExpenses: formatMinor(total.plannedExpenses),
            overdueExpenses: formatMinor(total.overdueExpenses),
          },
        ]
      : [];
  });
}
