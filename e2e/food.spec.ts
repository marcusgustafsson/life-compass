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
const work = (id: string) => '/workspaces/' + id + '/food';
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function check(page: Page) {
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
}
async function draft(page: Page, name: string) {
  await button(page, 'Nytt recept').press('Enter');
  await expect(page.getByLabel('Receptnamn')).toBeFocused();
  await page.getByLabel('Receptnamn').fill(name);
  await page.getByLabel('Ingrediens 1', { exact: true }).fill('Pasta');
  await page.getByLabel('Mängd 1').fill('400');
  await page.getByLabel('Enhet 1').selectOption('g');
  await button(page, 'Lägg till ingrediens').click();
  await page.getByLabel('Ingrediens 2', { exact: true }).fill('Salt');
  await page.getByLabel('Gör så här').fill('Koka pastan.\nSmaka av.');
  await page.getByLabel('Kategorier').fill('Vardag, Lunch');
  await page.getByLabel('Taggar').fill('Snabb');
  await page.getByLabel('Förberedelse (min)').fill('10');
}
const openRecipe = (page: Page, title: string) => button(page, title).click();
test('saves a personal recipe from overview and cooks scaled servings without overwriting it', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'chef@example.test');
  await page.goto(system.url + '/overview/' + u.personalWorkspaceId);
  await page
    .locator('article')
    .getByRole('link', { name: 'Mat & inköp' })
    .click();
  await draft(page, 'Pasta med tomat');
  await check(page);
  await button(page, 'Spara recept').click();
  await expect(page.getByText('400 g', { exact: true })).toBeVisible();
  await page.getByLabel('Portioner').fill('2');
  await expect(page.getByText('200 g', { exact: true })).toBeVisible();
  await page.getByLabel('Portioner').fill('6');
  await expect(page.getByText('600 g', { exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: /Pasta/ }).check();
  await check(page);
  await page.screenshot({
    path: info.outputPath('cooking.png'),
    fullPage: true,
  });
  await button(page, 'Lägg till i favoriter').click();
  await expect(button(page, 'Ta bort från favoriter')).toBeEnabled();
  await page.reload();
  await button(page, 'Favoriter').click();
  await page.getByLabel('Sök recept').fill('xyz');
  await expect(button(page, 'Pasta med tomat')).toHaveCount(0);
  await page.getByLabel('Sök recept').fill('tomat');
  await expect(page.getByLabel('Kategori', { exact: true })).toBeHidden();
  await button(page, 'Fler filter').press('Enter');
  await page.getByLabel('Kategori', { exact: true }).selectOption('Lunch');
  await page.getByLabel('Tagg', { exact: true }).selectOption('Snabb');
  await page.getByLabel('Högst antal minuter för förberedelse').fill('5');
  await expect(button(page, 'Pasta med tomat')).toHaveCount(0);
  await page.getByLabel('Högst antal minuter för förberedelse').fill('10');
  await expect(button(page, 'Pasta med tomat')).toBeVisible();
  await check(page);
  await page.screenshot({
    path: info.outputPath('recipes.png'),
    fullPage: true,
  });
  await button(page, 'Lista').click();
  await openRecipe(page, 'Pasta med tomat');
  await expect(
    page.getByRole('heading', { name: 'Pasta med tomat' }),
  ).toBeFocused();
  await expect(page.getByLabel('Portioner')).toHaveValue('4');
  await button(page, 'Duplicera').click();
  await page.getByLabel('Receptnamn').fill('Kopia');
  await button(page, 'Spara recept').click();
  await expect(page.getByRole('heading', { name: 'Kopia' })).toBeVisible();
  await button(page, 'Arkivera').click();
  await button(page, 'Arkiv').click();
  await openRecipe(page, 'Kopia');
  await button(page, 'Återställ').click();
  await expect(button(page, 'Kopia')).toBeVisible();
});
test('defaults to the only group, rejects personal access and handles concurrent drafts', async ({
  page,
  browser,
  system,
}) => {
  const u = await login(page, system.url, 'alva@example.test');
  const other = await browser.newContext();
  try {
    const b = await other.newPage();
    await login(b, system.url, 'kim@example.test');
    const g = await command(page, system.url, '/api/groups', {
      name: 'Vänner',
    });
    const invite = await command(
      page,
      system.url,
      '/api/groups/' + g.id + '/invitations',
      { email: 'kim@example.test' },
    );
    await command(
      b,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const privatePath = work(u.personalWorkspaceId);
    await page.goto(system.url + privatePath);
    await draft(page, 'Hemligt recept');
    await button(page, 'Spara recept').click();
    await expect(
      page.getByRole('heading', { name: 'Hemligt recept' }),
    ).toBeVisible();
    await b.goto(system.url + privatePath);
    await expect(b.getByRole('alert')).toBeVisible();
    expect(
      (
        await b.request.get(system.url + '/api' + privatePath + '/recipes')
      ).status(),
    ).toBe(404);
    await page.goto(system.url + '/food');
    await draft(page, 'Gruppens middag');
    await button(page, 'Spara recept').click();
    await expect(
      page.getByRole('heading', { name: 'Gruppens middag' }),
    ).toBeVisible();
    await b.goto(system.url + '/food');
    await openRecipe(b, 'Gruppens middag');
    await expect(b.getByText('Hemligt recept')).toHaveCount(0);
    await button(b, 'Redigera').click();
    await b.getByLabel('Receptnamn').fill('Kims förslag');
    await button(page, 'Redigera').click();
    await page.getByLabel('Receptnamn').fill('Alvas förslag');
    await button(page, 'Spara recept').click();
    await expect(
      page.getByRole('heading', { name: 'Alvas förslag' }),
    ).toBeVisible();
    await button(b, 'Spara recept').click();
    await expect(b.getByRole('alert')).toBeVisible();
    await expect(b.getByLabel('Receptnamn')).toHaveValue('Kims förslag');
    await button(b, 'Hämta senaste version').click();
    await expect(b.getByLabel('Receptnamn')).toHaveValue('Alvas förslag');
  } finally {
    await other.close();
  }
});
test('retries failed reads and rolls back an unsuccessful favorite', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'testcook@example.test');
  const url = work(u.personalWorkspaceId);
  await page.route(
    '**/food/recipes',
    (r) => r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await page.goto(system.url + url);
  await button(page, 'Försök igen').click();
  await draft(page, 'Nudlar');
  await button(page, 'Spara recept').click();
  await page.route('**/favorite', (r) =>
    r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
  );
  await button(page, 'Lägg till i favoriter').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(button(page, 'Lägg till i favoriter')).toBeEnabled();
});

test('asks for a workspace when several groups exist and keeps the selected scope', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'multiple@example.test');
  await command(page, system.url, '/api/groups', { name: 'Hemma' });
  await command(page, system.url, '/api/groups', { name: 'Stugan' });
  await page.goto(system.url + '/food');
  await expect(
    page.getByRole('link', { name: 'Grupp · Stugan' }),
  ).toBeVisible();
  await expect(button(page, 'Nytt recept')).toHaveCount(0);
  await page.getByRole('link', { name: 'Mitt liv', exact: true }).click();
  await expect(page).toHaveURL(system.url + work(u.personalWorkspaceId));
  await expect(page.getByText('Bara du kan se recepten här.')).toBeVisible();
  await page.goto(system.url + '/food');
  await page.getByRole('link', { name: 'Grupp · Hemma' }).click();
  await expect(page.getByText('Hemma', { exact: true })).toBeVisible();
  await expect(page.getByText(/Alla i gruppen kan läsa/)).toBeVisible();
});
