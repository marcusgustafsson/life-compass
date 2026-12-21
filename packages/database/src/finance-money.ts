import {
  moneyInput,
  supportedCurrency,
  type CurrencyTotal,
  type FinanceAccount,
} from '@kompass/contracts/finance';
export function parseMinor(value: string): bigint {
  const canonical = moneyInput.parse(value);
  return BigInt(canonical.replace('.', ''));
}
export function formatMinor(value: bigint): string {
  const sign = value < 0n ? '-' : '';
  const digits = (value < 0n ? -value : value).toString().padStart(3, '0');
  return sign + digits.slice(0, -2) + '.' + digits.slice(-2);
}
export function sumBalances(
  accounts: Pick<FinanceAccount, 'kind' | 'currency' | 'amount'>[],
): CurrencyTotal[] {
  if (accounts.length > 100) throw new Error('RANGE_TOO_LARGE');
  const sums = new Map<string, { assets: bigint; liabilities: bigint }>();
  for (const account of accounts) {
    const currency = supportedCurrency.parse(account.currency),
      amount = parseMinor(account.amount);
    const total = sums.get(currency) ?? { assets: 0n, liabilities: 0n };
    if (account.kind === 'asset') total.assets += amount;
    else if (account.kind === 'liability') total.liabilities += amount;
    else throw new Error('INVALID_INPUT');
    sums.set(currency, total);
  }
  return supportedCurrency.options.flatMap((currency) => {
    const total = sums.get(currency);
    return total
      ? [
          {
            currency,
            assets: formatMinor(total.assets),
            liabilities: formatMinor(total.liabilities),
            net: formatMinor(total.assets - total.liabilities),
          },
        ]
      : [];
  });
}
