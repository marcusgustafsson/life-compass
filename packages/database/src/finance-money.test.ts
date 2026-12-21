import { it, expect } from 'vitest';
import { parseMinor, formatMinor, sumBalances } from './finance-money';
it('keeps decimal arithmetic exact without floating point or mixed currencies', () => {
  expect(parseMinor('0.10') + parseMinor('0.20')).toBe(30n);
  expect(formatMinor(30n)).toBe('0.30');
  expect(formatMinor(-5n)).toBe('-0.05');
  expect(
    sumBalances([
      { kind: 'asset', currency: 'SEK', amount: '0.10' },
      { kind: 'asset', currency: 'SEK', amount: '0.20' },
      { kind: 'liability', currency: 'SEK', amount: '0.15' },
      { kind: 'liability', currency: 'USD', amount: '5.00' },
    ]),
  ).toEqual([
    { currency: 'SEK', assets: '0.30', liabilities: '0.15', net: '0.15' },
    { currency: 'USD', assets: '0.00', liabilities: '5.00', net: '-5.00' },
  ]);
});
it('retains the exact largest permitted total and zero balances', () => {
  expect(
    sumBalances(
      Array.from({ length: 100 }, () => ({
        kind: 'asset' as const,
        currency: 'EUR' as const,
        amount: '9999999999999.99',
      })),
    ),
  ).toEqual([
    {
      currency: 'EUR',
      assets: '999999999999999.00',
      liabilities: '0.00',
      net: '999999999999999.00',
    },
  ]);
  expect(sumBalances([])).toEqual([]);
  expect(
    sumBalances([{ kind: 'asset', currency: 'SEK', amount: '0.00' }])[0]?.net,
  ).toBe('0.00');
});
it('rejects invalid raw monetary strings before arithmetic', () => {
  for (const value of ['1e3', '0.001', '-1.00', '10000000000000.00'])
    expect(() => parseMinor(value)).toThrow();
});
