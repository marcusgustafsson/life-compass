import { createHash } from 'node:crypto';
import {
  planningView,
  savingsDTO,
  expenseDTO,
  savingsArchivedView,
  expensesArchivedView,
} from '../../../../packages/contracts/src/finance-planning';
import type { DemoClient } from './client';
import { shift } from './dates';
// Stable, workspace-namespaced demo identities survive title/status edits.
// This identifier derivation is not used for authentication or secrecy.
function demoId(workspace: string, key: string) {
  const hex = createHash('sha256')
    .update('kompass-demo-planning-v1:' + workspace + ':' + key)
    .digest('hex');
  return (
    hex.slice(0, 8) +
    '-' +
    hex.slice(8, 12) +
    '-8' +
    hex.slice(13, 16) +
    '-a' +
    hex.slice(17, 20) +
    '-' +
    hex.slice(20, 32)
  );
}
export async function seedFinancePlanning(
  client: DemoClient,
  workspace: string,
) {
  const root = '/api/workspaces/' + workspace + '/finance/planning',
    view = await client.get(root, planningView),
    today = view.context.today,
    month = today.slice(0, 7);
  const ids = new Set([...view.savings, ...view.expenses].map((row) => row.id));
  for (const kind of ['savings', 'expenses'] as const) {
    let before: string | null = null;
    do {
      const page: { items: { id: string }[]; nextCursor: string | null } =
        await client.get<{
          items: { id: string }[];
          nextCursor: string | null;
        }>(
          root + '/' + kind + '/archived' + (before ? '?before=' + before : ''),
          kind === 'savings' ? savingsArchivedView : expensesArchivedView,
        );
      for (const row of page.items) ids.add(row.id);
      before = page.nextCursor;
    } while (before);
  }
  for (const [key, title, amount, paused] of [
    ['buffer', 'En lugnare buffert', '1500.00', false],
    ['adventure', 'Nästa gemensamma äventyr', '800.00', true],
  ] as const) {
    const id = demoId(workspace, key);
    if (ids.has(id)) continue;
    const input = {
      id,
      title,
      note: 'Fiktiv sparavsikt. Inga pengar flyttas.',
      currency: 'SEK',
      amount,
      startMonth: month,
      endMonth: null,
    };
    const row = await client.post(root + '/savings', input, savingsDTO);
    if (paused && row.version === 1)
      await client.post(
        root + '/savings/' + id + '/edit',
        {
          ...input,
          paused: true,
          archived: false,
          expectedVersion: 1,
        },
        savingsDTO,
      );
  }
  for (const [key, title, amount, date, completed] of [
    [
      'equipment',
      'Utrustning inför nästa utflykt',
      '1200.00',
      shift(today, 14),
      false,
    ],
    [
      'service',
      'Cykelservice att följa upp',
      '650.00',
      shift(today, -5),
      false,
    ],
    ['course', 'En kurs att prova tillsammans', '900.00', today, true],
  ] as const) {
    const id = demoId(workspace, key);
    if (ids.has(id)) continue;
    const input = {
      id,
      title,
      note: 'Fiktiv planerad utgift. Klar betyder avslutad planering, inte en bokförd betalning.',
      currency: 'SEK',
      amount,
      date,
    };
    const row = await client.post(root + '/expenses', input, expenseDTO);
    if (completed && row.version === 1)
      await client.post(
        root + '/expenses/' + id + '/edit',
        {
          ...input,
          completed: true,
          archived: false,
          expectedVersion: 1,
        },
        expenseDTO,
      );
  }
}
