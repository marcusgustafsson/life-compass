import { test, expect } from './fixtures';
import { login, command } from './wheel-fixtures';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const next = (page: Page) => button(page, 'Nästa').press('Enter');
const fits = async (page: Page) => {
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
};
test('private check-in from the overview, optional answers, history, editing and deletion', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'alone@example.test');
  await page.goto(system.url + '/overview');
  const start = page.getByRole('link', {
    name: 'Gör en check-in',
    exact: true,
  });
  await expect(start).toBeVisible();
  const begin = Date.now();
  await start.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Hur mår jag?' }),
  ).toBeFocused();
  await page.getByLabel('Okej', { exact: true }).check();
  await next(page);
  await next(page);
  await next(page);
  await next(page);
  await expect(page.getByLabel('Behåll för mig själv')).toBeChecked();
  await button(page, 'Spara privat').press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Min historik' }),
  ).toBeVisible();
  expect(Date.now() - begin).toBeLessThan(60000);
  await page.reload();
  await button(page, 'Redigera').click();
  await page.getByLabel('Datum', { exact: true }).fill('2024-02-29');
  await page.getByLabel('Lite kämpigt').check();
  await next(page);
  await next(page);
  await page.getByLabel('Egen tid').check();
  await next(page);
  await next(page);
  await button(page, 'Spara privat').click();
  await expect(
    page.getByRole('region', { name: 'Min historik' }),
  ).toContainText('Egen tid');
  await page.getByText('Min utveckling', { exact: true }).click();
  await expect(page.getByRole('table')).toContainText('Lite kämpigt');
  await fits(page);
  await page.screenshot({ path: info.outputPath('history.png') });
  await page.goto(system.url + '/overview');
  await expect(
    page.getByRole('region', { name: 'Mående & behov' }),
  ).toContainText('Lite kämpigt');
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/check-ins',
  );
  await button(page, 'Ta bort').click();
  await button(page, 'Ja, ta bort').click();
  await expect(page.getByText('Lite kämpigt')).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Gör en check-in' }),
  ).toBeVisible();
});
test('preview excludes notes, visibility is named and revocation reaches a live weekly conversation', async ({
  page,
  browser,
  system,
}, info) => {
  test.setTimeout(65000);
  const other = await browser.newContext({
    viewport: info.project.use.viewport ?? null,
  });
  try {
    const partner = await other.newPage();
    const a = await login(page, system.url, 'a@example.test');
    await login(partner, system.url, 'partner@example.test');
    const g = await command(page, system.url, '/api/groups', { name: 'Hemma' });
    const invite = await command(
      page,
      system.url,
      '/api/groups/' + g.id + '/invitations',
      { email: 'partner@example.test' },
    );
    await command(
      partner,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const { workspaceId } = await (
      await page.request.get(system.url + '/api/groups/' + g.id)
    ).json();
    await page.goto(
      system.url + '/workspaces/' + a.personalWorkspaceId + '/check-ins?new=1',
    );
    await expect(
      page.getByRole('heading', { name: 'Hur mår jag?' }),
    ).toBeVisible();
    await page.getByLabel('Ganska bra').check();
    await next(page);
    await page.getByLabel('7', { exact: true }).check();
    await next(page);
    await page.getByLabel('Vila', { exact: true }).check();
    await page.getByLabel('Närhet', { exact: true }).check();
    await fits(page);
    await page.screenshot({ path: info.outputPath('needs.png') });
    await next(page);
    await page.getByLabel(/Vad skulle jag vilja/).fill('En privat tanke');
    await next(page);
    await page.getByLabel('Dela med min partner').check();
    await expect(button(page, 'Spara och dela')).toBeDisabled();
    await page
      .getByLabel('Mottagare', { exact: true })
      .selectOption({ index: 1 });
    const preview = page.getByRole('region', { name: 'Det här delas' });
    await expect(preview).toContainText('partner');
    await expect(preview).toContainText('Närhet');
    await expect(preview).not.toContainText('En privat tanke');
    await fits(page);
    await button(page, 'Spara och dela').click();
    await expect(button(page, 'Återkalla delning')).toBeVisible();
    await partner.goto(system.url + '/overview');
    const panel = partner.getByRole('region', { name: 'Mående & behov' });
    await expect(panel).toContainText('Närhet');
    await expect(partner.locator('main')).not.toContainText('En privat tanke');
    await partner.goto(system.url + '/overview/' + workspaceId);
    await expect(panel).not.toContainText('Närhet');
    await button(partner, 'Visa delade check-ins').click();
    await expect(panel).toContainText('Närhet');
    await partner.goto(system.url + '/workspaces/' + workspaceId + '/week');
    await button(partner, 'Starta veckostunden').click();
    const guide = partner.getByRole('region', { name: 'Vår veckostund' });
    await expect(guide).not.toContainText('Närhet');
    await button(partner, 'Visa delade check-ins').click();
    await expect(guide).toContainText('Närhet');
    await button(page, 'Återkalla delning').click();
    await expect(button(page, 'Dela')).toBeVisible();
    await expect(
      guide.getByText('Inga delade check-ins att visa här.'),
    ).toBeVisible({ timeout: 22000 });
    await expect(guide).not.toContainText('Närhet');
    await button(page, 'Dela').click();
    await page
      .getByLabel('Mottagare', { exact: true })
      .selectOption({ index: 1 });
    await button(page, 'Bekräfta delning').click();
    await partner.goto(system.url + '/overview');
    await expect(panel).toContainText('Närhet');
    await other.setOffline(true);
    await expect(panel).not.toContainText('Närhet');
    await button(page, 'Återkalla delning').click();
    await expect(button(page, 'Dela')).toBeVisible();
    await other.setOffline(false);
    await partner.reload();
    await expect(panel).toContainText('Gör en check-in');
    await expect(panel).not.toContainText('Närhet');
  } finally {
    await other.close();
  }
});

test('keeps the next action reachable and focuses the result on return to history', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'focus@example.test');
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/check-ins?new=1',
  );
  await page.getByLabel('Okej', { exact: true }).check();
  await next(page);
  await next(page);
  await expect.soft(button(page, 'Nästa')).toBeInViewport({ ratio: 1 });
  await next(page);
  await next(page);
  await button(page, 'Spara privat').press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Min historik' }),
  ).toBeFocused();
});
test('rechecks on window focus, hides stale results through failure and supports retry', async ({
  page,
  system,
}) => {
  await login(page, system.url, 'stale@example.test');
  await command(page, system.url, '/api/check-ins', {
    action: 'create',
    day: '2023-02-02',
    mood: 'heavy',
    energy: null,
    needs: ['appreciation'],
    note: 'hidden',
    share: null,
  });
  await page.goto(system.url + '/overview');
  const panel = page.getByRole('region', { name: 'Mående & behov' });
  await expect(panel).toContainText('Uppskattning');
  await page.route(
    '**/api/check-ins/latest*',
    (route) => route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(panel.getByRole('alert')).toBeVisible();
  await expect(panel).not.toContainText('Uppskattning');
  await button(page, 'Hämta igen').click();
  await expect(panel).toContainText('Uppskattning');
});
