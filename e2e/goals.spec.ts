import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
async function command(
  page: Page,
  base: string,
  path: string,
  body: object,
  method = 'POST',
) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const r = await page.request.fetch(base + path, {
    method,
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data: body,
  });
  expect(r.ok()).toBe(true);
  return r.json();
}
async function login(page: Page, base: string, email: string) {
  await command(page, base, '/api/development/accounts', {
    email,
    displayName: email.split('@')[0],
  });
  await command(page, base, '/api/onboarding', {});
  return (await (await page.request.get(base + '/api/session')).json()).user;
}

test('uses standalone financial and frequency goals with dates, ownership and immutable update history', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'goals@example.test');
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/goals',
  );
  await expect(
    page.getByRole('heading', { name: 'Mål', exact: true, level: 1 }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Nytt mål' }).click();
  await page.getByLabel('Måltyp').selectOption('financial');
  await page.getByLabel('Målets namn').fill('Resekassa');
  await page.getByLabel('Utgångsvärde').fill('0');
  await page.getByLabel('Nuvarande värde').fill('25,50');
  await page.getByLabel('Målvärde', { exact: true }).fill('100');
  await page.getByLabel('Valuta').fill('SEK');
  await page.getByLabel('Startdatum', { exact: true }).fill('2027-01-01');
  await page.getByLabel('Måldatum', { exact: true }).fill('2027-12-31');
  await page.getByLabel('Ansvarig', { exact: true }).selectOption(user.id);
  await page.getByRole('button', { name: 'Spara mål' }).click();
  const card = page.getByRole('article', { name: 'Resekassa', exact: true });
  await expect(card).toContainText('25,50');
  await expect(card).toContainText('SEK');
  await expect(card).toContainText('2027-12-31');
  await card.getByRole('button', { name: 'Visa målhistorik' }).click();
  const history = card.getByRole('region', {
    name: 'Målhistorik',
    exact: true,
  });
  await expect(history).toContainText('Målet skapades');
  await expect(history).toContainText('Utgångsvärde: 0,00');
  await card.getByRole('button', { name: 'Redigera mål' }).click();
  await page.getByLabel('Nuvarande värde').fill('70');
  await page
    .getByLabel('Kommentar till uppdateringen')
    .fill('Vi lade undan mer');
  await page.getByRole('button', { name: 'Spara mål' }).click();
  await expect(history).toContainText('Vi lade undan mer');
  await expect(history).toContainText('25,50');
  await expect(history).toContainText('70,00');
  await page.getByRole('button', { name: 'Nytt mål' }).click();
  await page.getByLabel('Måltyp').selectOption('frequency');
  await page.getByLabel('Målets namn').fill('Promenader i januari');
  await page.getByLabel('Periodens början').fill('2027-01-01');
  await page.getByLabel('Periodens slut').fill('2027-01-31');
  await page.getByLabel('Antal hittills').fill('2');
  await page.getByLabel('Önskat antal').fill('4');
  await page.getByRole('button', { name: 'Spara mål' }).click();
  const frequency = page.getByRole('article', {
    name: 'Promenader i januari',
    exact: true,
  });
  await expect(frequency).toContainText('2 / 4');
  await expect(frequency).toContainText('50 %');
  await expect(frequency).toContainText('2027-01-31');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('goals-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});
for (const race of ['first-read', 'view-failure'] as const)
  test(
    'refreshes an open goal history after a linked milestone changes: ' + race,
    async ({ page, system }) => {
      const user = await login(page, system.url, 'derived@example.test'),
        r = '/api/workspaces/' + user.personalWorkspaceId,
        p = r + '/plans/2027';
      await command(page, system.url, p, {
        timeZone: 'Europe/Stockholm',
        vision: '',
        theme: 'Riktning',
        priorities: '',
        more: '',
        less: '',
        quarters: [1, 2, 3, 4].map((quarter) => ({
          quarter,
          theme: '',
          priorities: '',
        })),
      });
      const goal = await command(page, system.url, r + '/goals', {
        type: 'milestone',
        title: 'Vår riktning',
        description: '',
        motivation: '',
        progressNote: '',
        areaId: null,
        status: 'planned',
        baseline: null,
        current: null,
        target: null,
        unit: '',
      });
      await command(page, system.url, p + '/milestones', {
        title: 'Första etappen',
        description: '',
        successDefinition: '',
        targetDate: '2027-03-01',
        areaId: null,
        goalId: goal.id,
        assigneeId: null,
        status: 'planned',
      });
      await page.goto(
        system.url + '/workspaces/' + user.personalWorkspaceId + '/year/2027',
      );
      const card = page.getByRole('article', {
        name: 'Vår riktning',
        exact: true,
      });
      let release!: () => void, started!: () => void;
      const gate = new Promise<void>((r) => (release = r)),
        arrived = new Promise<void>((r) => (started = r));
      let first = true;
      if (race === 'first-read')
        await page.route(
          '**' + r + '/goals/' + goal.id + '/history',
          async (route) => {
            if (!first) return route.continue();
            first = false;
            const response = await route.fetch();
            started();
            await gate;
            await route.fulfill({ response }).catch(() => {});
          },
        );
      await card.getByRole('button', { name: 'Visa målhistorik' }).click();
      const history = card.getByRole('region', {
        name: 'Målhistorik',
        exact: true,
      });
      if (race === 'first-read') await arrived;
      else await expect(history).toContainText('0 av 1');
      await page
        .getByRole('article', { name: 'Första etappen', exact: true })
        .getByRole('button', { name: 'Redigera milstolpe' })
        .click();
      await page
        .getByLabel('Status', { exact: true })
        .selectOption('completed');
      if (race === 'view-failure')
        await page.route(
          '**' + p + '/view',
          (route) =>
            route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
          { times: 1 },
        );
      await page.getByRole('button', { name: 'Spara milstolpe' }).click();
      if (race === 'first-read') {
        await expect(history).toContainText('1 av 1');
        release();
      } else {
        await expect(page.getByRole('alert')).toBeVisible();
        await page.getByRole('button', { name: 'Försök igen' }).click();
      }
      await expect(history).toContainText('1 av 1');
      await expect(history).toContainText('0 av 1');
      await expect(history).toContainText('Milstolparna ändrades');
    },
  );
test('refreshes standalone goal history even when the view reload fails once', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'retrygoals@example.test'),
    r = '/api/workspaces/' + user.personalWorkspaceId;
  await command(page, system.url, r + '/goals', {
    type: 'qualitative',
    title: 'Riktning',
    description: '',
    motivation: '',
    progressNote: '',
    areaId: null,
    status: 'planned',
    baseline: null,
    current: null,
    target: null,
    unit: '',
  });
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/goals',
  );
  const card = page.getByRole('article', { name: 'Riktning', exact: true });
  await card.getByRole('button', { name: 'Visa målhistorik' }).click();
  const history = card.getByRole('region', {
    name: 'Målhistorik',
    exact: true,
  });
  await expect(history).toContainText('Målet skapades');
  await card.getByRole('button', { name: 'Redigera mål' }).click();
  await page.getByLabel('Kommentar till uppdateringen').fill('Ny reflektion');
  await page.route(
    '**' + r + '/goals/view',
    (route) => route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Spara mål' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Försök igen' }).click();
  await expect(history).toContainText('Ny reflektion');
});
