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
  const headings = [
    'Överblick',
    'Vi tillsammans',
    'Vår riktning',
    'Vår vardag',
    'Reflektion',
    'Inställningar',
  ];
  await expect(nav.getByRole('heading', { level: 2 })).toHaveText(headings);
  for (const name of headings)
    await expect(nav.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.locator('nav [aria-current=page]:visible')).toHaveCount(1);
  const current = nav.locator('[aria-current=page]');
  await expect(current).toHaveText('Årshjulet');
  for (const [name, path] of [
    ['Veckoplanering', 'week'],
    ['Kalender', 'calendar'],
    ['Uppgifter & checklistor', 'tasks'],
    ['Mat & inköp', 'food'],
    ['Familjen', 'family'],
    ['Vår relation', 'relationship'],
    ['Mående & behov', 'check-ins'],
    ['Livskompassen', 'compass'],
    ['Livshjulet', 'wheel'],
    ['Drömmar & vision', 'dreams'],
    ['Historik', 'history/2020'],
    ['Mål', 'goals'],
    ['Ekonomi', 'finance'],
    ['Delade reflektioner', 'shared'],
  ] as const) {
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      personal + '/' + path,
    );
  }
  await expect(nav.getByRole('link', { name: 'Drömmar' })).toHaveCount(1);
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
  await nav.getByRole('link', { name: 'Min profil' }).click();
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
  await nav.getByRole('link', { name: 'Hushåll och grupper' }).click();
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
  await expect(nav.locator('[aria-current=page]')).toHaveText(
    'Delade reflektioner',
  );
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Hoppa till innehåll' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await nav.getByRole('link', { name: 'Hushåll och grupper' }).focus();
  await expect(
    nav.getByRole('link', { name: 'Hushåll och grupper' }),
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

test('opens contextual help by keyboard without losing a draft, then resets on a new topic or workspace', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url);
  const group = await command(page, system.url, '/api/groups', {
    name: 'Hemma',
  });
  const { workspaceId } = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  const personal = '/workspaces/' + user.personalWorkspaceId;
  await page.goto(system.url + personal + '/tasks');
  const draft = page.getByLabel('Fånga en uppgift');
  await draft.fill('Ett osparat förslag');
  const help = page.getByRole('button', {
    name: 'Hjälp med Uppgifter',
    exact: true,
  });
  await expect(help).toHaveAttribute('aria-expanded', 'false');
  await help.press('Enter');
  const panel = page
    .getByRole('region', { name: 'Uppgifter', exact: true })
    .filter({ hasText: 'Börja här' });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('inkorgen');
  await expect(panel).toContainText('projekt');
  await expect(help).toHaveAttribute('aria-expanded', 'true');
  await help.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('help.png') });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await help.press('Escape');
  await expect(help).toBeFocused();
  await expect(panel).toHaveCount(0);
  await expect(draft).toHaveValue('Ett osparat förslag');
  await help.press('Space');
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption(workspaceId);
  await expect(page).toHaveURL(
    system.url + '/workspaces/' + workspaceId + '/tasks',
  );
  await expect(help).toHaveAttribute('aria-expanded', 'false');
  await expect(draft).toHaveValue('');
  const nav = await menu(page);
  await nav.getByRole('link', { name: 'Livskompassen', exact: true }).click();
  await page.getByRole('button', { name: 'Hjälp med Livskompassen' }).click();
  await expect(
    page.getByRole('region', { name: 'Livskompassen', exact: true }),
  ).toContainText('livsuppdrag');
  await menu(page);
  await nav.getByRole('link', { name: 'Övningar', exact: true }).click();
  const exercises = page.getByRole('button', { name: 'Hjälp med Övningar' });
  await expect(exercises).toHaveAttribute('aria-expanded', 'false');
  await exercises.click();
  await expect(
    page.getByRole('region', { name: 'Övningar', exact: true }),
  ).toContainText('utkast');
  await page.goBack();
  await expect(
    page.getByRole('button', { name: 'Hjälp med Livskompassen' }),
  ).toHaveAttribute('aria-expanded', 'false');
});

test('connects membership to the group overview and explains shared versus private wheels', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url);
  const group = await command(page, system.url, '/api/groups', {
    name: 'Hemma',
  });
  const { workspaceId } = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  await page.goto(system.url + '/groups/' + group.id);
  const link = page.getByRole('link', { name: 'Öppna gruppens överblick' });
  await expect(link).toHaveAttribute('href', '/overview/' + workspaceId);
  await link.click();
  await expect(
    page.getByRole('button', { name: 'Hjälp med Överblick' }),
  ).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'Visa arbetsyta' }),
  ).toHaveValue(workspaceId);
  await expect(
    page.getByRole('heading', { name: 'Hemma', level: 1 }),
  ).toBeVisible();
  const nav = await menu(page);
  await nav.getByRole('link', { name: 'Livshjulet', exact: true }).click();
  const help = page.getByRole('button', { name: 'Hjälp med Livshjulet' });
  await help.click();
  const panel = page.getByRole('region', { name: 'Livshjulet', exact: true });
  await expect(panel).toContainText('Alla i gruppen');
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption(user.personalWorkspaceId);
  await expect(help).toHaveAttribute('aria-expanded', 'false');
  await help.click();
  await expect(panel).toContainText('Bara du');
  await expect(panel).toContainText('Planera nästa steg');
});
