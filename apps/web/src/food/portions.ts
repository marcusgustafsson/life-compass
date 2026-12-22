import { quantity } from '@kompass/contracts/food';
// A scaled amount is a rational. Use a finite decimal only when exact.
export function scale(value: string | null, base: number, servings: number) {
  if (![base, servings].every((n) => Number.isInteger(n) && n >= 1 && n <= 100))
    throw new RangeError();
  if (value === null) return '';
  const input = quantity.parse(value),
    fraction = input.split('.')[1] ?? '';
  let n = BigInt(input.replace('.', '')) * BigInt(servings);
  let d = 10n ** BigInt(fraction.length) * BigInt(base);
  let a = n,
    b = d;
  while (b) {
    [a, b] = [b, a % b];
  }
  n /= a;
  d /= a;
  const whole = n / d;
  let rem = n % d;
  if (!rem) return String(whole);
  let rest = d;
  for (const factor of [2n, 5n]) while (rest % factor === 0n) rest /= factor;
  if (rest !== 1n) return (whole ? whole + ' ' : '') + rem + '/' + d;
  let text = whole + ',';
  while (rem) {
    rem *= 10n;
    text += String(rem / d);
    rem %= d;
  }
  return text;
}
