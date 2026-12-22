import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
const route = (id: string) => '/workspaces/' + id + '/finance/scenarios';
async function command(
  page: Page,
  base: string,
  path: string,
  data: object,
  method = 'POST',
) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const response = await page.request.fetch(base + path, {
    method,
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data,
  });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}
async function login(page: Page, base: string, email: string) {
  await command(page, base, '/api/development/accounts', {
    email,
    displayName: 'Kalkyltest',
  });
  await command(page, base, '/api/onboarding', {});
  return (await (await page.request.get(base + '/api/session')).json()).user;
}
async function open(page: Page, base: string, id: string) {
  await page.goto(base + route(id));
  await expect(
    page.getByRole('heading', { name: 'Kapitalscenarier', exact: true }),
  ).toBeVisible();
}
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const calculate = (page: Page) =>
  page.getByRole('button', { name: 'Beräkna scenarier', exact: true });
const result = (page: Page) =>
  page.getByRole('region', { name: 'Jämförelse', exact: true });
const refreshAccess = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
  });
test('calculates independent scenarios with accessible data and no finance mutations', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'scenario-main@example.test');
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/finance',
  );
  await page
    .getByRole('link', { name: 'Kapitalscenarier', exact: true })
    .click();
  const writes: string[] = [];
  page.on('request', (r) => {
    if (
      r.method() !== 'GET' &&
      new URL(r.url()).pathname.includes('/api/workspaces/')
    )
      writes.push(r.url());
  });
  await field(page, 'Startkapital').fill('100');
  await field(page, 'Antal år').fill('1');
  await field(page, 'Årsränta A (%)').fill('12');
  await field(page, 'Årsränta B (%)').fill('-12');
  await calculate(page).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Jämförelse', exact: true }),
  ).toBeFocused();
  await expect(
    page.getByRole('region', { name: 'Scenario A', exact: true }),
  ).toContainText('112,67 SEK');
  await expect(
    page.getByRole('region', { name: 'Scenario B', exact: true }),
  ).toContainText('88,65 SEK');
  await expect(
    page.getByRole('region', { name: 'Scenario B', exact: true }),
  ).toContainText('-11,35 SEK');
  await page.getByText('Visa årsöversikt', { exact: true }).click();
  await expect(page.getByRole('table')).toContainText('112,67 SEK');
  await expect(
    page.getByRole('img', {
      name: 'Kapital över tid: scenario A, scenario B och insatt kapital',
    }),
  ).toBeVisible();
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
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('scenarios-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(page.getByRole('table')).toBeVisible();
  expect(writes).toEqual([]);
});
test('validates partial input, removes stale results and supports fictional example and reset', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'scenario-validation@example.test');
  await open(page, system.url, u.personalWorkspaceId);
  await calculate(page).click();
  await expect(result(page)).toBeVisible();
  await field(page, 'Startkapital').fill('1,');
  await expect(result(page)).toHaveCount(0);
  await calculate(page).click();
  await expect(field(page, 'Startkapital')).toBeFocused();
  await expect(field(page, 'Startkapital')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await field(page, 'Startkapital').fill('1,25');
  await field(page, 'Antal år').fill('51');
  await calculate(page).click();
  await expect(field(page, 'Antal år')).toBeFocused();
  await page
    .getByRole('button', { name: 'Fyll i fiktivt exempel', exact: true })
    .click();
  await expect(field(page, 'Startkapital')).toHaveValue('100000');
  await expect(result(page)).toHaveCount(0);
  await calculate(page).click();
  await expect(result(page)).toContainText('280 000,00 SEK');
  await expect(result(page)).toContainText('Startkapital: 100 000,00 SEK');
  await page.getByText('Visa årsöversikt', { exact: true }).click();
  await expect(page.getByRole('table')).toContainText('280 000,00 SEK');
  await expect(
    result(page)
      .locator('figure > p')
      .filter({ hasText: /^Kapital/ }),
  ).toHaveText('Kapital · 397 624,36 SEK');
  await field(page, 'Valuta').selectOption('USD');
  await expect(result(page)).toHaveCount(0);
  await calculate(page).click();
  await expect(result(page)).toContainText('280 000,00 USD');
  await page
    .getByRole('button', { name: 'Nollställ kalkylen', exact: true })
    .click();
  await expect(field(page, 'Startkapital')).toHaveValue('0');
  await expect(result(page)).toHaveCount(0);
});
test('keeps extreme valid projections finite and within the page at mobile widths', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'scenario-max@example.test');
  await open(page, system.url, u.personalWorkspaceId);
  for (const name of ['Startkapital', 'Månadssparande'])
    await field(page, name).fill('9999999999999,99');
  await field(page, 'Antal år').fill('50');
  await field(page, 'Årsränta A (%)').fill('50');
  await field(page, 'Årsränta B (%)').fill('-50');
  await field(page, 'Inflation per år (%)').fill('20');
  await calculate(page).click();
  await expect(result(page)).toBeVisible();
  expect(await result(page).locator('svg').innerHTML()).not.toMatch(
    /NaN|Infinity/,
  );
  await page.getByText('Visa årsöversikt', { exact: true }).click();
  await expect(page.getByRole('row')).toHaveCount(52);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});
test('scopes drafts to workspace and preserves them only through transient read recovery', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'scenario-scopes@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Scenario-gruppen',
  });
  const g = (
    await (
      await page.request.get(system.url + '/api/groups/' + group.id)
    ).json()
  ).workspaceId;
  await open(page, system.url, u.personalWorkspaceId);
  await field(page, 'Startkapital').fill('7654321');
  await page.route('**/api/overview/' + u.personalWorkspaceId, (r) =>
    r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
  );
  await refreshAccess(page);
  await expect(field(page, 'Startkapital')).toBeHidden();
  await page.unroute('**/api/overview/' + u.personalWorkspaceId);
  await page.getByRole('button', { name: 'Försök igen', exact: true }).click();
  await expect(field(page, 'Startkapital')).toHaveValue('7654321');
  await page.evaluate((path) => {
    history.pushState({}, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, route(g));
  await expect(field(page, 'Startkapital')).toHaveValue('0');
  await field(page, 'Startkapital').fill('54321');
  await page.reload();
  await expect(field(page, 'Startkapital')).toHaveValue('0');
});
test('denies unrelated private workspaces and clears calculator after group revocation', async ({
  page,
  browser,
  system,
}) => {
  const context = await browser.newContext(),
    member = await context.newPage();
  try {
    const owner = await login(page, system.url, 'scenario-owner@example.test');
    const b = await login(member, system.url, 'scenario-member@example.test');
    await member.goto(system.url + route(owner.personalWorkspaceId));
    await expect(
      member.getByText('Arbetsytan är inte tillgänglig.', { exact: true }),
    ).toBeVisible();
    await expect(field(member, 'Startkapital')).toHaveCount(0);
    const group = await command(page, system.url, '/api/groups', {
      name: 'Scenariogrupp',
    });
    const invitation = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'scenario-member@example.test' },
    );
    await command(
      member,
      system.url,
      '/api/invitations/' +
        new URL(invitation.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const w = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
    await open(member, system.url, w);
    await field(member, 'Startkapital').fill('7654321');
    await calculate(member).click();
    await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/members/' + b.id,
      {},
      'DELETE',
    );
    await refreshAccess(member);
    await expect(field(member, 'Startkapital')).toHaveCount(0);
    await expect(result(member)).toHaveCount(0);
  } finally {
    await context.close();
  }
});
test('returns to scenarios after anonymous sign-in', async ({
  page,
  system,
}) => {
  const email = 'scenario-return@example.test',
    u = await login(page, system.url, email);
  await page.context().clearCookies();
  await page.goto(system.url + route(u.personalWorkspaceId));
  await page
    .getByRole('link', { name: 'Logga in eller skapa konto', exact: true })
    .click();
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(
    route(u.personalWorkspaceId),
  );
  await field(page, 'E-post för testkonto').fill(email);
  await field(page, 'Namn').fill('Kalkyltest');
  await page
    .getByRole('button', { name: 'Fortsätt med testkonto', exact: true })
    .click();
  await expect(page).toHaveURL(system.url + route(u.personalWorkspaceId));
  await expect(field(page, 'Startkapital')).toBeVisible();
});
