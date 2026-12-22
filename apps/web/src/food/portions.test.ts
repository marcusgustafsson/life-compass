import { expect, it } from 'vitest';
import { scale } from './portions';
it('scales from the saved serving count each time with no decimal drift', () => {
  expect(scale('400', 4, 2)).toBe('200');
  expect(scale('400', 4, 6)).toBe('600');
  expect(scale('0.1', 1, 3)).toBe('0,3');
  expect(scale('0.125', 4, 1)).toBe('0,03125');
  expect(scale(null, 4, 6)).toBe('');
  expect(scale('1', 3, 2)).toBe('2/3');
  expect(scale('1', 3, 4)).toBe('1 1/3');
  expect(() => scale('3', 0, 2)).toThrow();
});
import * as quantities from './portions';
import type { Ingredient } from '@kompass/contracts/food';
const item = (
  quantity: string | null,
  unit: Ingredient['unit'],
  name = 'Mjöl',
  confirmed = true,
) => ({
  name,
  quantity,
  unit,
  category: 'Mat',
  preparation: '',
  note: '',
  optional: false,
  ...(confirmed ? { shoppingName: name } : {}),
});
function plan(
  ingredients: Ingredient[],
  servings = 1,
  base = 1,
  date = '2026-12-28',
) {
  return {
    date,
    servings,
    recipeId: date,
    recipeVersion: 1,
    snapshot: { ingredients, title: 'Bröd', servings: base },
  };
}
it('sums only confirmed compatible units, retaining exact contributions', () => {
  const totals = quantities.requirements([
    plan([item('500', 'g'), item('2', 'dl', 'Mjölk'), item('1', 'piece')]),
    plan(
      [item('0.5', 'kg', 'MJÖL'), item('300', 'ml', 'Mjölk')],
      1,
      1,
      '2027-01-01',
    ),
  ]);
  expect(totals).toMatchObject([
    {
      name: 'Mjöl',
      amount: '1',
      unit: 'kg',
      sources: [
        { date: '2026-12-28', amount: '500' },
        { date: '2027-01-01', amount: '0,5' },
      ],
    },
    { name: 'Mjölk', amount: '5', unit: 'dl' },
    { name: 'Mjöl', amount: '1', unit: 'piece' },
  ]);
});
it('keeps ambiguous rows, packages, unquantified amounts and mass/volume separate and excludes optional rows', () => {
  const rows = [
    item('1', 'g'),
    item('1', 'ml'),
    item('1', 'package'),
    item('2', 'package'),
    item(null, null),
    item(null, null),
    item('1', 'g', 'Mjöl', false),
    item('1', 'g', 'Mjöl', false),
    { ...item('1', 'kg'), optional: true },
  ];
  expect(quantities.requirements([plan(rows)])).toHaveLength(8);
});
it('uses rational contributions even for thirds and teaspoons', () => {
  const rows = [
    item('1', 'tsp'),
    item('1', 'tsp'),
    item('1', 'tsp'),
    item('1', 'tbsp'),
    item('0.1', 'l'),
  ];
  expect(quantities.requirements([plan(rows, 1, 3)])).toMatchObject([
    { amount: '43 1/3', unit: 'ml' },
  ]);
});
it('recognizes repeated lines from one immutable recipe but never guesses across versions', () => {
  const rows = [item('400', 'g', 'Pasta', false)];
  const base = plan(rows);
  const second = { ...base, date: '2026-12-29' };
  const third = { ...base, date: '2026-12-30', recipeVersion: 2 };
  expect(quantities.requirements([base, second, third])).toMatchObject([
    { amount: '800', unit: 'g' },
    { amount: '400', unit: 'g' },
  ]);
});
it('sums manual and direct additions without losing their individual identities or the original category', () => {
  const meal = plan([item('500', 'g')]);
  const manual = {
    ...plan([item('0.25', 'kg')]),
    additionId: 'manual',
    origin: 'manual' as const,
  };
  const direct = {
    ...plan([item('500', 'g')], 1, 2),
    additionId: 'recipe',
    origin: 'recipe' as const,
  };
  const rows = quantities.requirements([meal, manual, direct]);
  expect(rows).toMatchObject([
    {
      category: 'Mat',
      amount: '1',
      unit: 'kg',
      signature: '1000/1',
      sources: [
        { origin: 'meal', amount: '500' },
        { origin: 'manual', additionId: 'manual', amount: '0,25' },
        { origin: 'recipe', additionId: 'recipe', amount: '250' },
      ],
    },
  ]);
  expect(quantities.requirements([manual, direct])).toMatchObject([
    { amount: '500', unit: 'g' },
  ]);
  expect(quantities.requirements([meal, manual, direct])).toEqual(rows);
});
it('keeps unconfirmed manual items, unmeasured seasonings and packages separate even on the same day', () => {
  const manual = {
    ...plan([
      item('1', 'piece', 'Ägg', false),
      item(null, null),
      item('1', 'package'),
    ]),
    origin: 'manual' as const,
    additionId: 'one',
  };
  expect(
    quantities.requirements([manual, { ...manual, additionId: 'two' }]),
  ).toHaveLength(6);
});
