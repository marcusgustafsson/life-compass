import type { z } from 'zod';
import type {
  snapshotSummary,
  CurrencyTotal,
} from '@kompass/contracts/finance';
export type HistoryRow = Pick<
  z.infer<typeof snapshotSummary>,
  'asOf' | 'revision' | 'totals'
>;
export type HistoryPoint = {
  date: string;
  revision: number;
  net: string | null;
};
export function historySeries(rows: HistoryRow[]) {
  const latest = new Map<string, HistoryRow>();
  for (const row of rows)
    if (!latest.has(row.asOf) || latest.get(row.asOf)!.revision < row.revision)
      latest.set(row.asOf, row);
  const dates = [...latest.values()].sort((a, b) =>
    a.asOf.localeCompare(b.asOf),
  );
  const currencies = [
    ...new Set(dates.flatMap((r) => r.totals.map((t) => t.currency))),
  ].sort();
  return currencies.map((currency: CurrencyTotal['currency']) => ({
    currency,
    points: dates.map((row) => ({
      date: row.asOf,
      revision: row.revision,
      net: row.totals.find((t) => t.currency === currency)?.net ?? null,
    })),
  }));
}
