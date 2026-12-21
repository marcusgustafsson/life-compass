import { randomUUID } from 'node:crypto';
import {
  accountDTO,
  balanceView,
  archivedView,
  snapshotList,
  snapshotPreview,
  snapshotDTO,
  type FinanceAccount,
} from '../../../../packages/contracts/src/finance';
import type { DemoClient } from './client';
import { shift } from './dates';
export async function seedFinance(
  client: DemoClient,
  workspaceRoot: string,
  today: string,
) {
  const root = workspaceRoot + '/finance',
    accounts = (await client.get(root + '/accounts', balanceView)).accounts;
  async function account(
    title: string,
    amount: string,
    kind: 'asset' | 'liability' = 'asset',
    currency: 'SEK' | 'EUR' = 'SEK',
  ) {
    const existing = accounts.find((row) => row.title === title);
    if (existing) return existing;
    const row = await client.post(
      root + '/accounts',
      {
        id: randomUUID(),
        title,
        amount,
        kind,
        currency,
        note: 'Fiktivt exempelbelopp – ingen bankanslutning.',
      },
      accountDTO,
    );
    accounts.push(row);
    return row;
  }
  async function edit(row: FinanceAccount, amount: string, archived = false) {
    const updated = await client.post(
      root + '/accounts/' + row.id + '/edit',
      {
        id: row.id,
        title: row.title,
        kind: row.kind,
        currency: row.currency,
        note: row.note,
        amount,
        archived,
        expectedVersion: row.version,
      },
      accountDTO,
    );
    accounts[accounts.findIndex((account) => account.id === row.id)] = updated;
    return updated;
  }
  await account('Vardagskonto', '18500.00');
  let buffer = await account('Trygghetsbuffert', '30000.00'),
    funds = await account('Långsiktigt sparande', '110000.00'),
    loan = await account('Studielån', '66000.00', 'liability');
  await account('Resekassa', '650.00', 'asset', 'EUR');
  const archived = (await client.get(root + '/archived', archivedView)).items;
  if (!archived.some((row) => row.title === 'Avslutat sparkonto')) {
    const old = await account('Avslutat sparkonto', '0.00');
    await edit(old, '0.00', true);
  }
  const history = (await client.get(root + '/snapshots', snapshotList)).items;
  for (const [offset, bufferAmount, fundAmount, loanAmount] of [
    [-60, '30000.00', '110000.00', '66000.00'],
    [-30, '38000.00', '118000.00', '64000.00'],
    [0, '45000.00', '128000.00', '62000.00'],
  ] as const) {
    const asOf = shift(today, offset),
      note = 'Fiktiv lägesbild – demo';
    if (history.some((row) => row.asOf === asOf)) continue;
    if (buffer.amount !== bufferAmount)
      buffer = await edit(buffer, bufferAmount);
    if (funds.amount !== fundAmount) funds = await edit(funds, fundAmount);
    if (loan.amount !== loanAmount) loan = await edit(loan, loanAmount);
    const preview = await client.post(
      root + '/snapshot-preview',
      { asOf, note },
      snapshotPreview,
    );
    await client.post(
      root + '/snapshots',
      {
        asOf,
        note,
        requestId: randomUUID(),
        expectedContext: preview.expectedContext,
      },
      snapshotDTO,
    );
  }
}
