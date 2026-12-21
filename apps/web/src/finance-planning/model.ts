import type {
  SavingsPlan,
  PlannedExpense,
} from '@kompass/contracts/finance-planning';
export type Kind = 'savings' | 'expenses';
export type RecordValue = SavingsPlan | PlannedExpense;
export const values = (row: RecordValue) => ({
  id: row.id,
  title: row.title,
  note: row.note,
  currency: row.currency,
  amount: row.amount,
  ...('startMonth' in row
    ? { startMonth: row.startMonth, endMonth: row.endMonth }
    : { date: row.date }),
});
export const update = (row: RecordValue, changes: object = {}) => ({
  ...values(row),
  archived: row.archived,
  expectedVersion: row.version,
  ...('paused' in row ? { paused: row.paused } : { completed: row.completed }),
  ...changes,
});
