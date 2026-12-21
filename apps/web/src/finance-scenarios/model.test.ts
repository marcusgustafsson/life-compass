import { describe, expect, it } from 'vitest';
import { projectScenarios, scenarioInput } from './model';
const base = {
  start: '100',
  monthly: '0',
  years: '1',
  rateA: '0',
  rateB: '0',
  inflation: '0',
  currency: 'SEK' as const,
};
describe('capital scenarios', () => {
  it('separates contributions from growth and includes the initial year', () => {
    const result = projectScenarios({ ...base, monthly: '10' });
    expect(result.points).toEqual([
      {
        year: 0,
        contributed: '100.00',
        a: '100.00',
        b: '100.00',
        realA: '100.00',
        realB: '100.00',
      },
      {
        year: 1,
        contributed: '220.00',
        a: '220.00',
        b: '220.00',
        realA: '220.00',
        realB: '220.00',
      },
    ]);
  });
  it('compounds independently and applies negative rates before deposits', () => {
    const row = projectScenarios({ ...base, rateA: '12', rateB: '-12' })
      .points[1]!;
    expect(row.a).toBe('112.67');
    expect(row.b).toBe('88.65');
    expect(row.contributed).toBe('100.00');
  });
  it('adds deposits at month end, not at month start', () => {
    const row = projectScenarios({
      ...base,
      start: '0',
      monthly: '100',
      rateA: '12',
    }).points[1]!;
    expect(row.a).toBe('1268.25');
    expect(row.contributed).toBe('1200.00');
  });
  it('rounds each monthly balance half up at a cent boundary', () => {
    expect(
      projectScenarios({ ...base, start: '0.50', rateA: '12' }).points[1]!.a,
    ).toBe('0.62');
  });
  it('discounts purchasing power using annual inflation, not monthly nominal interest', () => {
    const rows = projectScenarios({
      ...base,
      start: '121',
      years: '2',
      inflation: '10',
    }).points;
    expect(rows[1]!.realA).toBe('110.00');
    expect(rows[2]!.realA).toBe('100.00');
    expect(rows[2]!.a).toBe('121.00');
  });
  it('accepts Swedish decimals and preserves cents beyond safe Number precision', () => {
    const result = projectScenarios({
      ...base,
      start: '9999999999999,99',
      monthly: '9999999999999.99',
      years: '50',
      currency: 'EUR',
    });
    expect(result.assumptions.start).toBe('9999999999999.99');
    expect(result.points.at(-1)!.a).toBe('6009999999999993.99');
    expect(result.points.at(-1)!.a).toBe(result.points.at(-1)!.contributed);
    expect(result.assumptions.currency).toBe('EUR');
  });
  it('bounds computational work and rejects malformed or misleading assumptions', () => {
    for (const [field, values] of Object.entries({
      start: ['', '-1', '1e3', 'NaN', 'Infinity', '1.001', '10000000000000'],
      monthly: ['-0.01'],
      rateA: ['-50.01', '50.01', '1.001', ''],
      rateB: ['Infinity'],
      inflation: ['-0.01', '20.01'],
      years: ['', '0', '51', '1.5', 'Infinity'],
      currency: ['GBP'],
    })) {
      for (const value of values)
        expect(
          scenarioInput.safeParse({ ...base, [field]: value }).success,
          field + ':' + value,
        ).toBe(false);
    }
    expect(() => projectScenarios({ ...base, years: '99999' })).toThrow();
  });
  it('handles all-zero and maximum positive/negative valid inputs', () => {
    expect(projectScenarios({ ...base, start: '0' }).points[1]!.a).toBe('0.00');
    const rows = projectScenarios({
      ...base,
      start: '9999999999999.99',
      monthly: '9999999999999.99',
      years: '50',
      rateA: '50',
      rateB: '-50',
      inflation: '20',
    }).points;
    expect(rows).toHaveLength(51);
    expect(BigInt(rows[50]!.a.replace('.', ''))).toBeGreaterThan(
      BigInt(rows[50]!.contributed.replace('.', '')),
    );
    expect(BigInt(rows[50]!.b.replace('.', ''))).toBeLessThan(
      BigInt(rows[50]!.contributed.replace('.', '')),
    );
    expect(rows[50]!.realA).toMatch(/^\d+\.\d{2}$/);
  });
});
