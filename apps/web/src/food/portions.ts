import { quantity, type Ingredient } from '@kompass/contracts/food';
type Ratio = { n: bigint; d: bigint };
function ratio(n: bigint, d: bigint): Ratio {
  let a = n,
    b = d;
  while (b) [a, b] = [b, a % b];
  return { n: n / a, d: d / a };
}
function amount(value: string, base: number, servings: number) {
  const input = quantity.parse(value);
  return ratio(
    BigInt(input.replace('.', '')) * BigInt(servings),
    10n ** BigInt(input.split('.')[1]?.length ?? 0) * BigInt(base),
  );
}
function display({ n, d }: Ratio) {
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
export function scale(value: string | null, base: number, servings: number) {
  if (![base, servings].every((n) => Number.isInteger(n) && n >= 1 && n <= 100))
    throw new RangeError();
  return value === null ? '' : display(amount(value, base, servings));
}
type Unit = NonNullable<Ingredient['unit']>;
const factors: Record<Unit, [Unit, bigint]> = {
  g: ['g', 1n],
  kg: ['g', 1000n],
  ml: ['ml', 1n],
  dl: ['ml', 100n],
  l: ['ml', 1000n],
  tsp: ['ml', 5n],
  tbsp: ['ml', 15n],
  piece: ['piece', 1n],
  package: ['package', 1n],
};
type Dinner = {
  date: string;
  servings: number;
  recipeId: string | null;
  recipeVersion: number | null;
  snapshot: {
    title: string;
    servings: number;
    ingredients: Ingredient[];
  } | null;
};
type Source = {
  date: string;
  title: string;
  line: number;
  amount: string;
  unit: Unit | null;
  name: string;
};
type Group = {
  name: string;
  unit: Unit | null;
  total: Ratio;
  sources: Source[];
};
// Call with the authorized meals of one workspace and period, in civil date order.
export function requirements(meals: Dinner[]) {
  const groups = new Map<string, Group>();
  for (const meal of meals) {
    const recipe = meal.snapshot;
    if (!recipe) continue;
    recipe.ingredients.forEach((row, line) => {
      if (row.optional) return;
      const [unit, factor] = row.unit
        ? factors[row.unit]
        : ([null, 1n] as const);
      const identity =
        !unit || unit === 'package'
          ? ['single', meal.date, line]
          : row.shoppingName
            ? [
                'confirmed',
                row.shoppingName
                  .normalize('NFC')
                  .replace(/\s+/gu, ' ')
                  .toLocaleLowerCase('sv'),
              ]
            : ['row', meal.recipeId, meal.recipeVersion, line];
      const key = JSON.stringify([unit, ...identity]);
      const group: Group = groups.get(key) ?? {
        name: row.shoppingName ?? row.name,
        unit,
        total: { n: 0n, d: 1n },
        sources: [],
      };
      const value = row.quantity
        ? amount(row.quantity, recipe.servings, meal.servings)
        : null;
      if (value) {
        const { n, d } = group.total;
        group.total = ratio(n * value.d + value.n * factor * d, d * value.d);
      }
      group.sources.push({
        date: meal.date,
        title: recipe.title,
        line,
        name: row.name,
        unit: row.unit,
        amount: value ? display(value) : '',
      });
      groups.set(key, group);
    });
  }
  return Array.from(
    groups.values(),
    ({ name, unit, total: { n, d }, sources }) => {
      if (sources.length === 1)
        return {
          name,
          unit: sources[0]!.unit,
          amount: sources[0]!.amount,
          sources,
        };
      if (unit === 'g' && n >= 1000n * d) unit = 'kg';
      if (unit === 'ml' && n >= 100n * d) unit = n >= 1000n * d ? 'l' : 'dl';
      return {
        name,
        unit,
        amount: unit ? display(ratio(n, d * factors[unit][1])) : '',
        sources,
      };
    },
  );
}
