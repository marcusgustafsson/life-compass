import { describe, expect, it } from 'vitest';
import { scenarioMoney } from './format-money';
describe('exact Swedish scenario money', () => {
  it.each([
    ['0.00', 'SEK', '0,00 SEK'],
    ['999.99', 'EUR', '999,99 EUR'],
    ['1000.00', 'USD', '1\u00a0000,00 USD'],
    ['280000.00', 'SEK', '280\u00a0000,00 SEK'],
    ['-1234567.89', 'SEK', '-1\u00a0234\u00a0567,89 SEK'],
    ['-0.01', 'EUR', '-0,01 EUR'],
    [
      '9007199254740993.01',
      'USD',
      '9\u00a0007\u00a0199\u00a0254\u00a0740\u00a0993,01 USD',
    ],
    [
      '123456789012345678901234567890.99',
      'SEK',
      '123\u00a0456\u00a0789\u00a0012\u00a0345\u00a0678\u00a0901\u00a0234\u00a0567\u00a0890,99 SEK',
    ],
  ])('formats %s without losing cents', (value, currency, expected) => {
    expect(scenarioMoney(value, currency)).toBe(expected);
  });
});
