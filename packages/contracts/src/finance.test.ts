import { it, expect } from 'vitest';
import { moneyInput, accountInput, accountUpdate } from './finance';
const valid = {
  id: '12345678-ABCD-4234-8234-123456789012',
  kind: 'asset',
  title: 'Mitt sparande',
  note: 'Manuellt',
  currency: 'SEK',
  amount: '10',
};
it('normalizes exact decimal inputs and rejects alternate or excessive precision', () => {
  expect(moneyInput.parse('10')).toBe('10.00');
  expect(moneyInput.parse('10.5')).toBe('10.50');
  expect(moneyInput.parse('0')).toBe('0.00');
  expect(moneyInput.parse('9999999999999.99')).toBe('9999999999999.99');
  for (const amount of [
    '-1',
    '+1',
    '1e3',
    '1,000',
    '0.001',
    '10000000000000',
    'NaN',
    'Infinity',
    '01',
    '',
  ])
    expect(moneyInput.safeParse(amount).success, amount).toBe(false);
});
it('bounds named manual records and rejects unsupported currencies or injected scope', () => {
  expect(accountInput.parse(valid)).toMatchObject({
    id: valid.id.toLowerCase(),
    amount: '10.00',
  });
  for (const patch of [
    { title: '' },
    { title: 'x'.repeat(81) },
    { note: 'x'.repeat(2001) },
    { currency: 'GBP' },
    { kind: 'income' },
    { workspaceId: valid.id },
    { archived: true },
  ])
    expect(accountInput.safeParse({ ...valid, ...patch }).success).toBe(false);
});
it('requires an explicit optimistic version and archive state for edits', () => {
  expect(accountUpdate.safeParse(valid).success).toBe(false);
  expect(
    accountUpdate.parse({ ...valid, archived: true, expectedVersion: 2 }),
  ).toMatchObject({ archived: true, expectedVersion: 2 });
  expect(
    accountUpdate.safeParse({ ...valid, archived: false, expectedVersion: 0 })
      .success,
  ).toBe(false);
});

it('accepts only the local finance return path', async () => {
  const { returnPath } = await import('./accounts');
  const path = '/workspaces/00000000-0000-4000-8000-000000000001/finance';
  expect(returnPath.safeParse(path).success).toBe(true);
  for (const suffix of [
    '/../groups',
    '?next=https://elsewhere.test',
    '#private',
  ])
    expect(returnPath.safeParse(path + suffix).success).toBe(false);
});
