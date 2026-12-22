import { it, expect } from 'vitest';
import type { SavingsPlan } from '@kompass/contracts/finance-planning';
import {
  buildSavingsPreview,
  sameSavingsPreview,
  savingsEligibility,
} from './savings-input-model';
const w = '550e8400-e29b-41d4-a716-446655440000';
const row = (id = 1, changes: Partial<SavingsPlan> = {}): SavingsPlan => ({
  id: '550e8400-e29b-41d4-a716-' + String(id).padStart(12, '0'),
  workspaceId: w,
  title: 'Plan ' + id,
  note: '',
  currency: 'SEK',
  amount: '0.10',
  startMonth: '2027-01',
  endMonth: '2027-03',
  paused: false,
  archived: false,
  version: 1,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...changes,
});
const build = (
  rows: SavingsPlan[],
  ids = rows.map((r) => r.id),
  month = '2027-01',
) => buildSavingsPreview(rows, ids, month, 'SEK', w);
it('adds exact cents only once and keeps selected source titles/ranges', () => {
  const a = row(),
    b = row(2, { amount: '0.20' });
  const p = build([a, b]);
  expect(p.amount).toBe('0.30');
  expect(p.plans.map((r) => r.title)).toEqual(['Plan 1', 'Plan 2']);
  expect(p.month).toBe('2027-01');
  expect(build([row(1, { amount: '0.00' })]).amount).toBe('0.00');
});
it('uses inclusive bounds and distinguishes paused/archived/currency and month exclusions', () => {
  expect(savingsEligibility(row(), '2027-01', 'SEK')).toBeUndefined();
  expect(savingsEligibility(row(), '2027-03', 'SEK')).toBeUndefined();
  expect(savingsEligibility(row(), '2026-12', 'SEK')).toBe('future');
  expect(savingsEligibility(row(), '2027-04', 'SEK')).toBe('ended');
  expect(
    savingsEligibility(row(1, { endMonth: null }), '2099-12', 'SEK'),
  ).toBeUndefined();
  for (const [changes, reason] of [
    [{ paused: true }, 'paused'],
    [{ archived: true }, 'archived'],
    [{ currency: 'EUR' }, 'currency'],
  ] as const)
    expect(savingsEligibility(row(1, changes), '2027-01', 'SEK')).toBe(reason);
});
it('rejects empty/duplicate/missing/out-of-scope/ineligible selections and invalid month', () => {
  const a = row();
  for (const ids of [[], [a.id, a.id], [row(2).id]])
    expect(() => build([a], ids)).toThrow();
  for (const changes of [
    { paused: true },
    { archived: true },
    { currency: 'EUR' as const },
    { startMonth: '2027-02' },
    { endMonth: '2026-12' },
    { workspaceId: row(9).id },
  ])
    expect(() => build([row(1, changes)])).toThrow();
  expect(() => build([a], [a.id], '2027-13')).toThrow();
});
it('rejects over-cap totals before they reach the calculator without floating-point rounding', () => {
  expect(build([row(1, { amount: '9999999999999.99' })]).amount).toBe(
    '9999999999999.99',
  );
  expect(() =>
    build([row(1, { amount: '9999999999999.99' }), row(2, { amount: '0.01' })]),
  ).toThrow('LIMIT');
});
it('compares only selected snapshots, independent of list order or unrelated edits', () => {
  const a = row(),
    b = row(2),
    first = build([a, b], [a.id]);
  expect(
    sameSavingsPreview(
      first,
      build([row(2, { amount: '10.00', version: 2 }), a], [a.id]),
    ),
  ).toBe(true);
  expect(sameSavingsPreview(build([a, b]), build([b, a]))).toBe(true);
  for (const change of [
    { version: 2 },
    { amount: '1.00' },
    { title: 'Changed' },
    { endMonth: null },
  ])
    expect(sameSavingsPreview(first, build([row(1, change)], [a.id]))).toBe(
      false,
    );
  expect(sameSavingsPreview(first, build([a], [a.id], '2027-02'))).toBe(false);
});
