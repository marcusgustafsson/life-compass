import { test, expect } from './fixtures';
import { DemoClient } from '../apps/api/src/demo/client';
import { seedFinancePlanning } from '../apps/api/src/demo/finance-planning';
import {
  planningView,
  savingsDTO,
} from '../packages/contracts/src/finance-planning';
import { balanceView, snapshotList } from '../packages/contracts/src/finance';
test('adds planning demo examples without replacing edited or archived records or touching actual balances', async ({
  page,
  system,
}) => {
  const client = new DemoClient(page.request, system.url),
    user = await client.login({
      email: 'alex.demo@kompass.test',
      displayName: 'Alex Demo',
    }),
    w = user.personalWorkspaceId,
    root = '/api/workspaces/' + w;
  const before = await client.get(root + '/finance/accounts', balanceView),
    history = await client.get(root + '/finance/snapshots', snapshotList);
  await seedFinancePlanning(client, w);
  const first = await client.get(root + '/finance/planning', planningView);
  expect(first.savings).toHaveLength(2);
  expect(first.expenses).toHaveLength(3);
  expect(first.savings.some((r) => r.paused)).toBe(true);
  expect(first.expenses.some((r) => r.completed)).toBe(true);
  expect(
    first.expenses.some((r) => !r.completed && r.date < first.context.today),
  ).toBe(true);
  const row = first.savings[0]!;
  await client.post(
    root + '/finance/planning/savings/' + row.id + '/edit',
    {
      id: row.id,
      title: 'Min egen demoändring',
      note: row.note,
      amount: '1.23',
      currency: row.currency,
      startMonth: row.startMonth,
      endMonth: row.endMonth,
      paused: row.paused,
      archived: true,
      expectedVersion: row.version,
    },
    savingsDTO,
  );
  await seedFinancePlanning(client, w);
  const after = await client.get(root + '/finance/planning', planningView);
  expect(after.savings).toHaveLength(1);
  expect(after.expenses).toEqual(first.expenses);
  const archive = await (
    await page.request.get(
      system.url + root + '/finance/planning/savings/archived',
    )
  ).json();
  expect(archive.items).toHaveLength(1);
  expect(archive.items[0]).toMatchObject({
    title: 'Min egen demoändring',
    amount: '1.23',
  });
  expect(await client.get(root + '/finance/accounts', balanceView)).toEqual(
    before,
  );
  expect(await client.get(root + '/finance/snapshots', snapshotList)).toEqual(
    history,
  );
});

test('preserves a concurrent user edit when demo creation replays after an archive restore between scans', async ({
  page,
  system,
}) => {
  const client = new DemoClient(page.request, system.url),
    user = await client.login({
      email: 'alex.demo@kompass.test',
      displayName: 'Alex Demo',
    }),
    w = user.personalWorkspaceId,
    root = '/api/workspaces/' + w + '/finance/planning';
  await seedFinancePlanning(client, w);
  const first = await client.get(root, planningView),
    row = first.savings.find((r) => r.paused)!;
  const values = {
    id: row.id,
    title: row.title,
    note: row.note,
    currency: row.currency,
    amount: row.amount,
    startMonth: row.startMonth,
    endMonth: row.endMonth,
    paused: row.paused,
  };
  const archived = await client.post(
    root + '/savings/' + row.id + '/edit',
    { ...values, archived: true, expectedVersion: row.version },
    savingsDTO,
  );
  let interleave = true;
  const originalGet = client.get.bind(client);
  // Both requests use the real API. Insert an actual user restore/edit between
  // the seed's active scan and archive scan, so neither scan sees this identity.
  client.get = async (path, schema) => {
    if (interleave && path === root + '/savings/archived') {
      interleave = false;
      await client.post(
        root + '/savings/' + row.id + '/edit',
        {
          ...values,
          title: 'Min ändring under uppdatering',
          amount: '7.25',
          paused: false,
          archived: false,
          expectedVersion: archived.version,
        },
        savingsDTO,
      );
    }
    return originalGet(path, schema);
  };
  await seedFinancePlanning(client, w);
  const after = await client.get(root, planningView);
  expect(after.savings.find((r) => r.id === row.id)).toMatchObject({
    title: 'Min ändring under uppdatering',
    amount: '7.25',
    paused: false,
  });
});
