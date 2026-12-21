import { z } from 'zod';
import { capitalAssumptions } from '@kompass/contracts/capital-scenarios';
import { moneyInput, supportedCurrency } from '@kompass/contracts/finance';
const decimalText = z
  .string()
  .trim()
  .transform((v) => v.replace(',', '.'));
const percent = (minimum: number, maximum: number) =>
  decimalText.pipe(
    z
      .string()
      .regex(/^-?(0|[1-9]\d?)(\.\d{1,2})?$/)
      .transform((v) => {
        const negative = v.startsWith('-');
        const [whole, fraction = ''] = v.replace('-', '').split('.');
        return (
          (Number(whole) * 100 + Number(fraction.padEnd(2, '0'))) *
          (negative ? -1 : 1)
        );
      })
      .pipe(z.number().int().min(minimum).max(maximum)),
  );
export const scenarioInput = z
  .strictObject({
    start: decimalText.pipe(moneyInput),
    monthly: decimalText.pipe(moneyInput),
    currency: supportedCurrency,
    years: z
      .string()
      .trim()
      .regex(/^(?:[1-9]|[1-4]\d|50)$/)
      .transform(Number),
    rateA: percent(-5000, 5000),
    rateB: percent(-5000, 5000),
    inflation: percent(0, 2000),
  })
  .pipe(capitalAssumptions);
export type ScenarioDraft = z.input<typeof scenarioInput>;
export type Assumptions = z.output<typeof scenarioInput>;
export type AnnualPoint = {
  year: number;
  contributed: string;
  a: string;
  b: string;
  realA: string;
  realB: string;
};
export type Projection = { assumptions: Assumptions; points: AnnualPoint[] };
export const cents = (value: string) => BigInt(value.replace('.', ''));
export function decimal(value: bigint): string {
  const sign = value < 0n ? '-' : '',
    absolute = value < 0n ? -value : value;
  return (
    sign + absolute / 100n + '.' + String(absolute % 100n).padStart(2, '0')
  );
}
// All callers use nonnegative balances and positive denominators.
const rounded = (numerator: bigint, denominator: bigint) =>
  (2n * numerator + denominator) / (2n * denominator);
export function projectScenarios(input: ScenarioDraft): Projection {
  const assumptions = scenarioInput.parse(input);
  const { start, monthly, years, rateA, rateB, inflation } = assumptions;
  let a = cents(start),
    b = a,
    contributed = a;
  const deposit = cents(monthly),
    points: AnnualPoint[] = [];
  const point = (year: number) => {
    const factor = 10000n ** BigInt(year),
      divisor = BigInt(10000 + inflation) ** BigInt(year);
    points.push({
      year,
      contributed: decimal(contributed),
      a: decimal(a),
      b: decimal(b),
      realA: decimal(rounded(a * factor, divisor)),
      realB: decimal(rounded(b * factor, divisor)),
    });
  };
  point(0);
  for (let month = 1; month <= years * 12; month++) {
    a = rounded(a * BigInt(120000 + rateA), 120000n) + deposit;
    b = rounded(b * BigInt(120000 + rateB), 120000n) + deposit;
    contributed += deposit;
    if (month % 12 === 0) point(month / 12);
  }
  return { assumptions, points };
}
