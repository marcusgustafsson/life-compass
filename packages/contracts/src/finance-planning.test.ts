import { it, expect } from 'vitest';
import {
  financeMonth,
  savingsInput,
  savingsUpdate,
  expenseInput,
  expenseUpdate,
} from './finance-planning';
const base = {
  id: '12345678-ABCD-4234-8234-123456789012',
  title: 'Plan',
  note: '',
  currency: 'SEK',
  amount: '0.10',
};
const savings = { ...base, startMonth: '2026-12', endMonth: null };
const expense = { ...base, date: '2024-02-29' };
it('normalizes exact plan amounts and rejects unsupported money or injected state', () => {
  expect(savingsInput.parse({ ...savings, amount: '10.5' })).toMatchObject({
    id: base.id.toLowerCase(),
    amount: '10.50',
  });
  expect(expenseInput.parse({ ...expense, amount: '0' }).amount).toBe('0.00');
  for (const patch of [
    { amount: '-1' },
    { amount: '+1' },
    { amount: '1e3' },
    { amount: '0.001' },
    { amount: '10000000000000' },
    { currency: 'GBP' },
    { workspaceId: base.id },
    { archived: false },
    { title: '' },
    { title: 'x'.repeat(81) },
    { note: 'x'.repeat(2001) },
  ]) {
    expect(savingsInput.safeParse({ ...savings, ...patch }).success).toBe(
      false,
    );
    expect(expenseInput.safeParse({ ...expense, ...patch }).success).toBe(
      false,
    );
  }
});
it('validates bounded inclusive month ranges without requiring an end month', () => {
  for (const month of ['1900-01', '2026-12', '2027-01', '2200-12'])
    expect(financeMonth.parse(month)).toBe(month);
  for (const month of [
    '1899-12',
    '2201-01',
    '2026-00',
    '2026-13',
    '2026-1',
    '2026-01-01',
  ])
    expect(financeMonth.safeParse(month).success).toBe(false);
  expect(savingsInput.parse({ ...savings, endMonth: '2026-12' }).endMonth).toBe(
    '2026-12',
  );
  expect(
    savingsInput.safeParse({ ...savings, endMonth: '2026-11' }).success,
  ).toBe(false);
  expect(
    savingsInput.parse({ ...base, startMonth: '2026-12' }).endMonth,
  ).toBeNull();
});
it('accepts past and leap-day expenses while rejecting invalid dates and future-domain overflow', () => {
  for (const date of ['1900-01-01', '2024-02-29', '2200-12-31'])
    expect(expenseInput.parse({ ...expense, date }).date).toBe(date);
  for (const date of ['1899-12-31', '2025-02-29', '2026-02-30', '2201-01-01'])
    expect(expenseInput.safeParse({ ...expense, date }).success).toBe(false);
});
it('requires explicit optimistic versions and all editable status flags', () => {
  expect(savingsUpdate.safeParse(savings).success).toBe(false);
  expect(expenseUpdate.safeParse(expense).success).toBe(false);
  expect(
    savingsUpdate.parse({
      ...savings,
      paused: true,
      archived: false,
      expectedVersion: 1,
    }),
  ).toMatchObject({ paused: true, archived: false });
  expect(
    expenseUpdate.parse({
      ...expense,
      completed: true,
      archived: false,
      expectedVersion: 1,
    }),
  ).toMatchObject({ completed: true, archived: false });
  expect(
    savingsUpdate.safeParse({
      ...savings,
      paused: false,
      archived: false,
      expectedVersion: 0,
    }).success,
  ).toBe(false);
  expect(
    expenseUpdate.safeParse({
      ...expense,
      completed: false,
      archived: false,
      expectedVersion: 0,
    }).success,
  ).toBe(false);
  expect(
    savingsUpdate.safeParse({
      ...savings,
      paused: false,
      archived: false,
      expectedVersion: 1,
      endMonth: '2026-11',
    }).success,
  ).toBe(false);
});
