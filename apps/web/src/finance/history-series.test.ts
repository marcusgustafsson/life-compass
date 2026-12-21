import { expect, it } from 'vitest';
import { historySeries } from './history-series';
const total = (currency: 'SEK' | 'EUR', net: string) => ({
  currency,
  net,
  assets: '0.00',
  liabilities: '0.00',
});
it('orders dates and selects the latest loaded revision before splitting currencies without inventing zeros', () => {
  const result = historySeries([
    { asOf: '2026-02-01', revision: 2, totals: [total('SEK', '-12.34')] },
    {
      asOf: '2026-01-01',
      revision: 1,
      totals: [total('SEK', '10.00'), total('EUR', '9.00')],
    },
    {
      asOf: '2026-02-01',
      revision: 1,
      totals: [total('SEK', '99.00'), total('EUR', '30.00')],
    },
    { asOf: '2026-03-01', revision: 1, totals: [total('EUR', '0.01')] },
  ]);
  expect(
    result
      .find((s) => s.currency === 'SEK')
      ?.points.map((p) => [p.date, p.net]),
  ).toEqual([
    ['2026-01-01', '10.00'],
    ['2026-02-01', '-12.34'],
    ['2026-03-01', null],
  ]);
  expect(
    result.find((s) => s.currency === 'EUR')?.points.map((p) => p.net),
  ).toEqual(['9.00', null, '0.01']);
});
it('retains exact large decimal labels and returns no invented series for empty data', () => {
  expect(historySeries([])).toEqual([]);
  expect(
    historySeries([
      {
        asOf: '2026-01-01',
        revision: 1,
        totals: [total('SEK', '999999999999999.99')],
      },
    ])[0]?.points[0]?.net,
  ).toBe('999999999999999.99');
});
