import { DemoClient } from '../apps/api/src/demo/client';
import {
  compassItem,
  missionHistory,
} from '../packages/contracts/src/planning';
import { setTimeout as delay } from 'node:timers/promises';
import AxeBuilder from '@axe-core/playwright';
import { request } from '@playwright/test';
import { test, expect } from './fixtures';
import {
  demoAccount,
  demoFriend,
  seedDemo,
  localDemoOrigin,
} from '../apps/api/src/demo/seed';
import { taskUpdate } from '../packages/contracts/src/everyday';
import { shift } from '../apps/api/src/demo/dates';

test('creates a connected demonstration, preserves edits and shows private/shared data at both viewport sizes', async ({
  page,
  system,
}, info) => {
  // Initial data creation respects the real 120/minute API rate limit.
  test.setTimeout(240000);
  const seeded = await seedDemo(system.url);
  const session = await (
    await page.request.get(system.url + '/api/session')
  ).json();
  expect(
    (
      await page.request.post(system.url + '/api/development/accounts', {
        headers: { origin: system.url, 'x-csrf-token': session.csrfToken },
        data: demoAccount,
      })
    ).ok(),
  ).toBe(true);
  const root = '/api/workspaces/' + seeded.workspaceId;
  async function get(path: string) {
    const response = await page.request.get(system.url + path);
    expect(response.ok(), path + ': ' + response.status()).toBe(true);
    return response.json();
  }
  const compass = await get(root + '/compass');
  expect(
    compass.items.filter((item: { kind: string }) => item.kind === 'area'),
  ).toHaveLength(6);
  expect((await get(root + '/assessments')).assessments).toHaveLength(3);
  const goals = (await get(root + '/goals')).goals;
  expect(new Set(goals.map((goal: { type: string }) => goal.type)).size).toBe(
    5,
  );
  const context = await get(root + '/weekly/context'),
    year = context.asOf.slice(0, 4);
  const annual = await get(root + '/plans/' + year + '/view');
  expect(annual.milestoneData.milestones).toHaveLength(4);
  expect(annual.reviewData.reviews).toHaveLength(1);
  expect((await get(root + '/projects')).projects).toHaveLength(3);
  const tasks = (await get(root + '/tasks')).tasks;
  expect(tasks.length).toBeGreaterThan(7);
  expect((await get(root + '/checklist-templates')).templates).toHaveLength(1);
  expect(
    (
      await get(
        root +
          '/calendar/view?from=' +
          context.currentWeek +
          '&to=' +
          shift(context.currentWeek, 7),
      )
    ).events.length,
  ).toBeGreaterThan(0);
  expect((await get(root + '/recurrence')).series).toHaveLength(2);
  expect(
    (await get(root + '/weekly/' + context.currentWeek)).plan.priorities,
  ).toHaveLength(2);
  expect(
    (await get(root + '/weekly/' + shift(context.currentWeek, -7) + '/reviews'))
      .reviews,
  ).toHaveLength(1);
  expect((await get(root + '/reminders')).reminders).toHaveLength(1);
  expect((await get(root + '/finance/accounts')).totals).toContainEqual({
    currency: 'SEK',
    assets: '191500.00',
    liabilities: '62000.00',
    net: '129500.00',
  });
  expect((await get(root + '/finance/snapshots')).items).toHaveLength(3);
  const planning = await get(root + '/finance/planning');
  expect(planning.savings).toHaveLength(2);
  expect(planning.expenses).toHaveLength(3);
  expect((await get(root + '/finance/archived')).items).toHaveLength(1);
  const groups = await get('/api/groups');
  const group = groups.find(
    (row: { workspaceId: string }) =>
      row.workspaceId === seeded.groupWorkspaceId,
  );
  expect((await get('/api/groups/' + group.id)).members).toHaveLength(2);
  const shared = await get(
    '/api/workspaces/' + seeded.groupWorkspaceId + '/shared',
  );
  expect(shared.copies).toHaveLength(1);
  expect(Object.keys(shared.copies[0].entries[0]).sort()).toEqual([
    'areaTitle',
    'desired',
    'satisfaction',
  ]);
  const first = tasks.find(
    (task: { title: string }) => task.title === 'Gör en packlista',
  );
  const freshSession = await get('/api/session');
  expect(
    (
      await page.request.post(
        system.url + root + '/tasks/' + first.id + '/edit',
        {
          headers: {
            origin: system.url,
            'x-csrf-token': freshSession.csrfToken,
          },
          data: taskUpdate.parse({
            ...first,
            description: 'Min egen ändring i demot',
            expectedVersion: first.version,
          }),
        },
      )
    ).ok(),
  ).toBe(true);
  expect((await seedDemo(system.url)).reused).toBe(true);
  const after = (await get(root + '/tasks')).tasks;
  expect(after).toHaveLength(tasks.length);
  expect(
    after.find((task: { id: string }) => task.id === first.id).description,
  ).toBe('Min egen ändring i demot');
  const friend = await request.newContext();
  try {
    const session = await (
      await friend.get(system.url + '/api/session')
    ).json();
    expect(
      (
        await friend.post(system.url + '/api/development/accounts', {
          headers: { origin: system.url, 'x-csrf-token': session.csrfToken },
          data: demoFriend,
        })
      ).ok(),
    ).toBe(true);
    expect([403, 404]).toContain(
      (await friend.get(system.url + root + '/compass')).status(),
    );
    const groupCompass = await friend.get(
      system.url + '/api/workspaces/' + seeded.groupWorkspaceId + '/compass',
    );
    expect(groupCompass.ok()).toBe(true);
    // Setup and browser navigation share the same loopback IP. Leave a full
    // request window for the two viewport journeys after the seed burst.
    const resetSeconds = Number(groupCompass.headers()['x-ratelimit-reset']);
    expect(resetSeconds).toBeGreaterThanOrEqual(0);
    expect(resetSeconds).toBeLessThanOrEqual(60);
    await delay(resetSeconds * 1000);
  } finally {
    await friend.dispose();
  }
  await page.goto(system.url + '/account?demo=1&returnTo=/overview');
  await page
    .getByRole('button', { name: 'Öppna demokontot', exact: true })
    .click();
  await expect(page).toHaveURL(system.url + '/overview');
  const agenda = page.getByRole('region', { name: 'Kommande' });
  await agenda.getByRole('radio', { name: 'Vecka', exact: true }).check();
  await expect(
    agenda.getByRole('link', { name: 'Söndagsstund för planering' }),
  ).toHaveCount(1);
  await expect(
    agenda.getByRole('link', { name: 'Planera nästa vecka ihop' }),
  ).toHaveAttribute(
    'href',
    '/workspaces/' +
      seeded.groupWorkspaceId +
      '/calendar?date=' +
      shift(context.currentWeek, 6) +
      '&view=day',
  );
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [path, title] of [
      ['/overview/' + seeded.workspaceId, 'Mitt liv'],
      ['/workspaces/' + seeded.workspaceId + '/wheel', 'Livshjul'],
      [
        '/workspaces/' + seeded.workspaceId + '/year/' + year,
        'Årsplan ' + year,
      ],
      ['/workspaces/' + seeded.workspaceId + '/finance', 'Ekonomi'],
    ] as const) {
      await page.goto(system.url + path);
      await expect(
        page.getByRole('heading', { name: title, level: 1, exact: true }),
      ).toBeVisible();
      if (path.includes('/overview/')) {
        await expect(
          page.getByRole('region', { name: 'Mål i fokus', exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole('region', {
            name: 'Milstolpar i blickfånget',
            exact: true,
          }),
        ).toBeVisible();
      }
      if (path.endsWith('/wheel'))
        await expect(
          page.getByRole('img', { name: 'Livshjul – nöjdhet per område' }),
        ).toBeVisible();
      if (path.endsWith('/finance')) {
        await expect(
          page.getByRole('img', { name: 'Sparat netto i SEK' }),
        ).toBeVisible();
        await expect(
          page.getByRole('img', { name: 'Sparat netto i EUR' }),
        ).toBeVisible();
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
      await page.screenshot({
        path: info.outputPath('demo-' + width + '-' + title + '.png'),
        fullPage: true,
      });
    }
  }
});
test('rejects remote demo targets before authentication or data creation', () => {
  for (const origin of [
    'https://example.com',
    'http://localhost.example.com',
    'http://user:password@localhost:5173',
    'http://localhost:5173/api',
    'http://localhost:5173/?target=elsewhere',
  ])
    expect(() => localDemoOrigin(origin)).toThrow('loopback origin');
  expect(localDemoOrigin('http://127.0.0.1:5173')).toBe(
    'http://127.0.0.1:5173',
  );
});

test('resumes incomplete demo setup without replacing renamed missions', async ({
  page,
  system,
}) => {
  test.setTimeout(180000);
  const client = new DemoClient(page.request, system.url);
  const users = [demoAccount, demoFriend];
  for (const user of users) {
    const actor = await client.login(user);
    await client.post(
      '/api/workspaces/' + actor.personalWorkspaceId + '/compass',
      { kind: 'mission', title: user.displayName + ' vill ha tid att vila' },
      compassItem,
    );
  }
  expect((await seedDemo(system.url)).reused).toBe(false);
  for (const user of users) {
    const actor = await client.login(user);
    const history = await client.get(
      '/api/workspaces/' + actor.personalWorkspaceId + '/mission/history',
      missionHistory,
    );
    expect(history.versions).toMatchObject([
      {
        title: user.displayName + ' vill ha tid att vila',
        version: 1,
        archived: false,
      },
    ]);
  }
});

test('opens the demo through the loopback alias without accepting posts from that origin', async ({
  page,
  system,
}) => {
  const alias = system.url.replace('127.0.0.1', 'localhost');
  const path = '/account?demo=1&returnTo=/overview';
  const session = await (
    await page.request.get(system.url + '/api/session')
  ).json();
  const rejected = await page.request.post(
    system.url + '/api/development/accounts',
    {
      headers: { origin: alias, 'x-csrf-token': session.csrfToken },
      data: demoAccount,
    },
  );
  expect(rejected.status()).toBe(403);
  const posts: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST') posts.push(req.url());
  });
  await page.goto(alias + path);
  await expect(page).toHaveURL(system.url + path);
  const open = page.getByRole('button', { name: 'Öppna demokontot' });
  await expect(open).toBeVisible();
  expect(posts).toEqual([]);
  await open.click();
  await expect(page).toHaveURL(system.url + '/overview');
  expect(posts).toEqual([system.url + '/api/development/accounts']);
  expect(
    (await (await page.request.get(system.url + '/api/session')).json()).user
      .email,
  ).toBe(demoAccount.email);
});

test('keeps demo sign-in feedback visible after a rejected request and waits for an explicit retry', async ({
  page,
  system,
}) => {
  await page.goto(system.url + '/account?demo=1&returnTo=/overview');
  const open = page.getByRole('button', { name: 'Öppna demokontot' });
  await page.route(
    '**/api/development/accounts',
    (route) => route.fulfill({ status: 403, json: { code: 'FORBIDDEN' } }),
    { times: 1 },
  );
  const refresh = page.waitForResponse(system.url + '/api/session');
  await open.click();
  await refresh;
  await expect(open).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(
    'Demokontot kunde inte öppnas',
  );
  await open.click();
  await expect(page).toHaveURL(system.url + '/overview');
});
