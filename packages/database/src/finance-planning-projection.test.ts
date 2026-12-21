import { it, expect } from 'vitest';
import { projectFinancePlanning } from './finance-planning-projection';
const saving = {
  currency: 'SEK' as const,
  amount: '0.10',
  startMonth: '2026-12',
  endMonth: null,
  paused: false,
  archived: false,
};
const expense = {
  currency: 'SEK' as const,
  amount: '0.15',
  date: '2026-12-21',
  completed: false,
  archived: false,
};
it('separates exact monthly savings and expenses by currency without inventing a budget', () => {
  expect(
    projectFinancePlanning(
      '2026-12-21',
      '2026-12',
      [
        saving,
        { ...saving, amount: '0.20' },
        { ...saving, currency: 'USD', amount: '3.50' },
      ],
      [expense],
    ),
  ).toEqual([
    {
      currency: 'SEK',
      monthlySavings: '0.30',
      plannedExpenses: '0.15',
      overdueExpenses: '0.00',
    },
    {
      currency: 'USD',
      monthlySavings: '3.50',
      plannedExpenses: '0.00',
      overdueExpenses: '0.00',
    },
  ]);
  expect(projectFinancePlanning('2026-12-21', '2026-12', [], [])).toEqual([]);
});
it('includes both range endpoints across year and domain boundaries', () => {
  const plan = { ...saving, startMonth: '2026-12', endMonth: '2027-01' };
  for (const [month, amount] of [
    ['2026-11', '0.00'],
    ['2026-12', '0.10'],
    ['2027-01', '0.10'],
    ['2027-02', '0.00'],
  ])
    expect(
      projectFinancePlanning('2026-12-21', month!, [plan], [])[0]
        ?.monthlySavings,
    ).toBe(amount);
  expect(
    projectFinancePlanning(
      '2200-12-31',
      '2200-12',
      [{ ...saving, startMonth: '1900-01' }],
      [],
    )[0]?.monthlySavings,
  ).toBe('0.10');
  expect(
    projectFinancePlanning(
      '2024-02-29',
      '2024-02',
      [],
      [{ ...expense, date: '2024-02-29' }],
    )[0],
  ).toEqual({
    currency: 'SEK',
    monthlySavings: '0.00',
    plannedExpenses: '0.15',
    overdueExpenses: '0.00',
  });
});
it('excludes paused and completed intentions but retains explicit zero currency totals', () => {
  expect(
    projectFinancePlanning(
      '2026-12-21',
      '2026-12',
      [
        { ...saving, paused: true },
        { ...saving, archived: true, currency: 'EUR' },
      ],
      [
        { ...expense, completed: true },
        { ...expense, archived: true, currency: 'EUR' },
      ],
    ),
  ).toEqual([
    {
      currency: 'SEK',
      monthlySavings: '0.00',
      plannedExpenses: '0.00',
      overdueExpenses: '0.00',
    },
  ]);
});
it('keeps overdue before today independent of the selected month and excludes expenses due today', () => {
  expect(
    projectFinancePlanning(
      '2026-12-21',
      '2027-01',
      [],
      [
        { ...expense, date: '2026-11-30' },
        expense,
        { ...expense, amount: '2.00', date: '2027-01-01' },
      ],
    ),
  ).toEqual([
    {
      currency: 'SEK',
      monthlySavings: '0.00',
      plannedExpenses: '2.00',
      overdueExpenses: '0.15',
    },
  ]);
  expect(
    projectFinancePlanning(
      '2026-12-21',
      '2026-11',
      [],
      [{ ...expense, date: '2026-11-30' }],
    )[0],
  ).toEqual({
    currency: 'SEK',
    monthlySavings: '0.00',
    plannedExpenses: '0.15',
    overdueExpenses: '0.15',
  });
});
it('keeps maximum totals exact and rejects out-of-bound projection inputs', () => {
  const plans = Array.from({ length: 100 }, () => ({
    ...saving,
    amount: '9999999999999.99',
  }));
  const expenses = Array.from({ length: 100 }, () => ({
    ...expense,
    amount: '9999999999999.99',
    date: '2026-12-20',
  }));
  expect(
    projectFinancePlanning('2026-12-21', '2026-12', plans, expenses),
  ).toEqual([
    {
      currency: 'SEK',
      monthlySavings: '999999999999999.00',
      plannedExpenses: '999999999999999.00',
      overdueExpenses: '999999999999999.00',
    },
  ]);
  expect(() =>
    projectFinancePlanning('2026-12-21', '2026-12', [...plans, saving], []),
  ).toThrow('RANGE_TOO_LARGE');
  expect(() =>
    projectFinancePlanning('2026-12-21', '2026-12', [], [...expenses, expense]),
  ).toThrow('RANGE_TOO_LARGE');
  expect(() =>
    projectFinancePlanning('2026-02-30', '2026-12', [], []),
  ).toThrow();
  expect(() =>
    projectFinancePlanning('2026-12-21', '2026-13', [], []),
  ).toThrow();
});
