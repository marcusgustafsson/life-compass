import { expect, test } from 'vitest';
import { estimatePilot } from './budget';
test('prices the smallest IPv4 plan with the same daily backup policy', () => {
  expect(estimatePilot({ ramGB: 0.5, snapshotGB: 0 }).sek).toBeCloseTo(
    62.93,
    2,
  );
});

test('quotes one month including 30 daily backups and 10 GB of snapshots', () => {
  const quote = estimatePilot();
  expect(quote.usd).toBeCloseTo(
    7 + 1.5 * 0.023 + (30 * 0.005) / 1000 + 10 * 0.05,
    7,
  );
  expect(quote.sek).toBeCloseTo(94.18, 2);
  expect(quote.underTarget).toBe(true);
  expect(estimatePilot({ ramGB: 2 }).sek).toBeCloseTo(156.68, 2);
  expect(estimatePilot({ snapshotGB: 0 }).sek).toBeCloseTo(87.93, 2);
});
test('flags extras, storage, exchange rate and the strict boundary before rounding', () => {
  for (const change of [
    { otherUSD: 0.5 },
    { snapshotGB: 20 },
    { sekPerUSD: 11 },
  ]) {
    expect(estimatePilot(change).underTarget).toBe(false);
  }
  const exact = { snapshotGB: 20, backupGB: 0, uploads: 0 };
  expect(estimatePilot(exact).underTarget).toBe(false);
  expect(estimatePilot({ ...exact, snapshotGB: 19.999 }).underTarget).toBe(
    true,
  );
  expect(estimatePilot({ vat: 0, sekPerUSD: 1 }).sek).toBeCloseTo(7.53465, 5);
});
test('rejects invalid planning assumptions', () => {
  for (const change of [
    { sekPerUSD: 0 },
    { uploads: 0.5 },
    { backupGB: -1 },
    { otherUSD: Infinity },
    { vat: NaN },
    { ramGB: 3 },
  ]) {
    expect(() => estimatePilot(change)).toThrow();
  }
});
