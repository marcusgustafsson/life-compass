import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
async function command(page: Page, base: string, path: string, body: object) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const response = await page.request.post(base + path, {
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data: body,
  });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}
async function login(page: Page, base: string, displayName = 'Alex') {
  await command(page, base, '/api/development/accounts', {
    email: 'navigation@example.test',
    displayName,
  });
  await command(page, base, '/api/onboarding', {});
  return (await (await page.request.get(base + '/api/session')).json()).user;
}
async function menu(page: Page) {
  const button = page.getByRole('button', { name: 'Meny', exact: true });
  if (
    (await button.isVisible()) &&
    (await button.getAttribute('aria-expanded')) === 'false'
  )
    await button.press('Enter');
  return page.getByRole('navigation', { name: 'Huvudnavigation' });
}
test('groups working destinations and follows workspace, keyboard and history', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url);
  await command(page, system.url, '/api/groups', { name: 'Hemma' });
  const data = await (
    await page.request.get(system.url + '/api/overview')
  ).json();
  const group = data.workspaces.find(
    (w: { kind: string }) => w.kind === 'group',
  ).id;
  const personal = '/workspaces/' + user.personalWorkspaceId;
  await page.goto(system.url + personal + '/year/2020');
  await expect(
    page.getByRole('heading', { name: 'Årsplan 2020', exact: true }),
  ).toBeVisible();
  const select = page
    .getByRole('complementary')
    .getByRole('combobox', { name: 'Visa arbetsyta' });
  await expect(select).toHaveValue(user.personalWorkspaceId);
  const nav = await menu(page);
  for (const name of ['Vardag', 'Riktning', 'Uppföljning'])
    await expect(nav.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.locator('nav [aria-current=page]:visible')).toHaveCount(1);
  const current = nav.locator('[aria-current=page]');
  await expect(current).toHaveText('Årshjulet');
  for (const [name, path] of [
    ['Veckoplanering', 'week'],
    ['Kalender', 'calendar'],
    ['Uppgifter', 'tasks'],
    ['Mat & inköp', 'food'],
    ['Livskompassen', 'compass'],
    ['Livshjulet', 'wheel'],
    ['Mål', 'goals'],
    ['Ekonomi', 'finance'],
    ['Reflektioner', 'shared'],
  ] as const) {
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      personal + '/' + path,
    );
  }
  await expect(nav.getByRole('link', { name: 'Drömmar' })).toHaveCount(0);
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
    path: info.outputPath('navigation.png'),
    fullPage: true,
  });
  if (info.project.name === 'mobile') {
    await current.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Meny', exact: true }),
    ).toBeFocused();
  }
  await select.selectOption(group);
  await expect(page).toHaveURL(
    system.url + '/workspaces/' + group + '/year/2020',
  );
  await expect(page.locator('main')).toContainText('Hemma');
  await menu(page);
  await nav
    .getByRole('link', { name: 'Livshjulet', exact: true })
    .press('Enter');
  await expect(page).toHaveURL(system.url + '/workspaces/' + group + '/wheel');
  await expect(page.locator('main')).toBeFocused();
  if (info.project.name === 'mobile') await expect(nav).toBeHidden();
  await page.goBack();
  await expect(select).toHaveValue(group);
  await menu(page);
  await expect(current).toHaveText('Årshjulet');
  await page.goto(system.url + personal + '/finance/planning');
  await menu(page);
  await expect(current).toHaveText('Ekonomi');
  await nav.getByRole('link', { name: 'Överblick' }).click();
  await expect(page).toHaveURL(
    system.url + '/overview/' + user.personalWorkspaceId,
  );
  await select.selectOption('all');
  await expect(page.getByRole('article')).toHaveCount(2);
});
test('offers actor-bound settings and remembers only the device menu preference', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url);
  await page.goto(system.url + '/overview');
  await expect(page.getByRole('article')).toHaveCount(1);
  const nav = await menu(page);
  await nav.getByRole('link', { name: 'Profil och inställningar' }).click();
  const field = page.getByLabel('Namn', { exact: true });
  await field.fill('Alexandra');
  await page.getByRole('button', { name: 'Spara namn' }).click();
  await expect(page.getByRole('heading', { name: 'Alexandra' })).toBeVisible();
  const compact = page.getByRole('checkbox', { name: 'Kompakt meny' });
  await compact.check();
  await page.reload();
  await expect(compact).toBeChecked();
  await expect(field).toHaveValue('Alexandra');
  await expect(
    page.getByRole('link', { name: 'Integritet och delning' }),
  ).toHaveAttribute(
    'href',
    '/workspaces/' + user.personalWorkspaceId + '/shared',
  );
  await menu(page);
  await nav.getByRole('link', { name: 'Grupper och medlemskap' }).click();
  await expect(page).toHaveURL(system.url + '/groups');
});
test('denied modules do not offer destinations or workspace labels from a previous scope', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url);
  await command(page, system.url, '/api/groups', { name: 'Privat grupp' });
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/tasks',
  );
  const sidebar = page.getByRole('complementary');
  await expect(sidebar.locator('option')).toContainText(['Privat grupp']);
  await page.goto(
    system.url + '/workspaces/00000000-0000-4000-8000-000000000001/tasks',
  );
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(sidebar.locator('option')).toHaveCount(0);
  await expect(sidebar.locator('a[href*="00000000"]')).toHaveCount(0);
});

test('starts a deep link at the skip link and keeps short desktop navigation reachable', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url);
  await page.setViewportSize({ width: 1024, height: 460 });
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/shared',
  );
  const nav = await menu(page);
  await expect(nav.locator('[aria-current=page]')).toHaveText('Reflektioner');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Hoppa till innehåll' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await nav.getByRole('link', { name: 'Grupper och medlemskap' }).focus();
  await expect(
    nav.getByRole('link', { name: 'Grupper och medlemskap' }),
  ).toBeInViewport();
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(
    page.getByRole('button', { name: 'Meny', exact: true }),
  ).toBeFocused();
  await expect(nav).toBeHidden();
});

test('recovers the workspace selector from a failed account projection without losing profile edits', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url);
  await page.route('**/api/overview', (route) =>
    route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
  );
  await page.goto(system.url + '/account');
  const sidebar = page.getByRole('complementary');
  const profile = page.getByLabel('Namn', { exact: true });
  await profile.fill('Alexandra');
  await expect(sidebar.getByRole('combobox')).toHaveCount(0);
  const retry = sidebar.getByRole('button', { name: 'Hämta arbetsytor igen' });
  await expect(retry).toBeVisible();
  await page.unroute('**/api/overview');
  await retry.click();
  await expect(
    sidebar.getByRole('combobox', { name: 'Visa arbetsyta' }),
  ).toHaveValue('all');
  await expect(
    sidebar.locator('option[value="' + user.personalWorkspaceId + '"]'),
  ).toHaveText('Mitt liv');
  await expect(profile).toHaveValue('Alexandra');
});
