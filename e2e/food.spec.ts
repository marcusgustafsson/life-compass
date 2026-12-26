import AxeBuilder from '@axe-core/playwright';
import type { Page, Route } from '@playwright/test';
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
test('distinguishes the repeated hour, identifies event source zones and returns keyboard focus after editing', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'clockmeal@example.test');
  const url = '/api/workspaces/' + u.personalWorkspaceId + '/calendar/events';
  for (const [title, zone, disambiguation] of [
    ['Tidigt', 'Europe/Stockholm', 'earlier'],
    ['Sent', 'Europe/Stockholm', 'later'],
    ['Resa', 'Europe/London', 'later'],
  ]) {
    await command(page, system.url, url, {
      title,
      kind: 'timed',
      localStart: '2027-10-31T02:30',
      timeZone: zone,
      disambiguation,
      durationMinutes: 15,
      description: '',
      location: '',
      category: 'other',
      participantIds: [],
    });
  }
  await page.goto(
    system.url + work(u.personalWorkspaceId) + '/week/2027-10-25',
  );
  const day = page.getByRole('article', { name: 'söndag 31 oktober' });
  await expect(day.getByText('Tidigt')).toBeVisible();
  await expect(day.getByRole('listitem').first()).toContainText('Tidigt', {
    timeout: 1000,
  });
  await expect.soft(day).toContainText('UTC+02:00', { timeout: 1000 });
  await expect.soft(day).toContainText('UTC+01:00', { timeout: 1000 });
  await expect.soft(day).toContainText('Europe/London', { timeout: 1000 });
  await day.getByRole('button', { name: 'Planera middag' }).press('Enter');
  await page.getByLabel('Typ av middag').selectOption('leftovers');
  await button(page, 'Spara middag').press('Enter');
  await expect(day.getByText('Rester')).toBeVisible();
  await expect(day.getByRole('button', { name: 'Ändra middag' })).toBeFocused();
});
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
    const kim = await login(b, system.url, 'kim@example.test');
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
    const privateWeek = privatePath + '/week/2026-12-28';
    const privateList = privatePath + '/shopping/2026-12-28';
    await page.goto(system.url + privateWeek);
    await button(page, 'Planera middag').first().click();
    await page
      .getByLabel('Välj recept', { exact: true })
      .selectOption({ label: 'Hemligt recept' });
    await button(page, 'Spara middag').click();
    await expect(page.getByText('400 g', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Inköpslista', exact: true }).click();
    await page.getByLabel('Vara', { exact: true }).fill('Privat kaffe');
    await button(page, 'Lägg till').click();
    await expect(
      page.getByRole('checkbox', { name: 'Privat kaffe' }),
    ).toBeVisible();
    for (const url of [privateWeek, privateList]) {
      await b.goto(system.url + url);
      await expect(b.getByRole('alert')).toBeVisible();
      await expect(b.getByText(/Privat kaffe|Hemligt recept/)).toHaveCount(0);
      expect(
        (
          await b.request.get(
            system.url + '/api' + url.replace('/week/', '/weeks/'),
          )
        ).status(),
      ).toBe(404);
    }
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
    await button(b, 'Avbryt').click();
    await b.getByRole('link', { name: 'Mat för veckan', exact: true }).click();
    await expect(b.getByText('Välj en dag för Alvas förslag.')).toBeVisible();
    await button(b, 'Planera middag').first().click();
    await button(b, 'Spara middag').click();
    await expect(b.getByText('400 g', { exact: true })).toBeVisible();
    const menuUrl = b.url();
    await page.goto(menuUrl);
    await expect(
      page.getByRole('article').first().getByText('Alvas förslag'),
    ).toBeVisible();
    await expect(page.getByText('Hemligt recept')).toHaveCount(0);
    for (const member of [page, b])
      await member
        .getByRole('link', { name: 'Inköpslista', exact: true })
        .click();
    await expect(b.getByText('400 g', { exact: true })).toBeVisible();
    await page.getByLabel('Vara', { exact: true }).fill('Sallad');
    await button(page, 'Lägg till').click();
    const salad = (member: Page) =>
      member.getByRole('checkbox', { name: /Sallad/ });
    await expect(salad(b)).toBeVisible({ timeout: 10000 });
    await expect(b.getByText('Privat kaffe')).toHaveCount(0);
    await expect(b.getByRole('checkbox', { name: /Pasta/ })).toHaveCount(1);
    await salad(b).check();
    await expect(salad(page)).toBeChecked({ timeout: 10000 });
    await expect(b.getByText('Hemligt recept')).toHaveCount(0);
    await b.goto(menuUrl);
    await expect(b.getByText('400 g', { exact: true })).toBeVisible();
    await command(
      page,
      system.url,
      '/api/groups/' + g.id + '/members/' + kim.id,
      {},
      'DELETE',
    );
    await b.getByRole('link', { name: 'Nästa vecka' }).click();
    await expect(b.getByRole('alert')).toBeVisible();
    await expect(b.getByText('Vänner', { exact: true })).toHaveCount(0);
    await expect(b.getByText('Alvas förslag')).toHaveCount(0);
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

test('plans a week beside calendar events and cooks the saved version until explicitly refreshed', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'menu@example.test');
  const path = work(u.personalWorkspaceId);
  const week = path + '/week/2024-12-30';
  await command(
    page,
    system.url,
    '/api/workspaces/' + u.personalWorkspaceId + '/calendar/events',
    {
      kind: 'all_day',
      title: 'Simskola',
      startDate: '2024-12-30',
      endDate: '2024-12-31',
      description: '',
      location: '',
      category: 'activity',
      participantIds: [],
    },
  );
  await page.goto(system.url + path);
  await draft(page, 'Pasta');
  await button(page, 'Spara recept').click();
  await button(page, 'Lägg till i favoriter').click();
  await expect(button(page, 'Ta bort från favoriter')).toBeEnabled();
  await page.getByRole('link', { name: 'Mat för veckan', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Mat för veckan' }),
  ).toBeVisible();
  await page.goto(system.url + week);
  const monday = page.getByRole('article', { name: 'måndag 30 december' });
  await expect(monday.getByText('Simskola')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(7);
  await monday.getByRole('button', { name: 'Planera middag' }).press('Enter');
  await page.getByLabel('Visa recept').selectOption('favorites');
  await page.getByLabel('Välj recept').selectOption({ label: 'Pasta' });
  await page.getByLabel('Portioner').fill('2');
  await check(page);
  await button(page, 'Spara middag').click();
  await expect(page.getByText('200 g', { exact: true })).toBeVisible();
  await expect(
    monday.getByRole('button', { name: 'Ändra middag' }),
  ).toBeFocused();
  await monday.getByRole('button', { name: 'Ändra middag' }).click();
  await page.getByLabel('Portioner').fill('6');
  await button(page, 'Spara middag').click();
  await expect(page.getByText('600 g', { exact: true })).toBeVisible();
  await monday.getByRole('button', { name: 'Ändra middag' }).click();
  await page.getByLabel('Ändring').selectOption('copy');
  await page.getByLabel('Till datum').fill('2025-01-02');
  await button(page, 'Spara middag').click();
  await expect(page.getByText('1,2 kg', { exact: true })).toBeVisible();
  await check(page);
  await page.screenshot({
    path: info.outputPath('meal-week.png'),
    fullPage: true,
  });
  await page.goto(system.url + path);
  await openRecipe(page, 'Pasta');
  await button(page, 'Redigera').click();
  await page.getByLabel('Mängd 1').fill('800');
  await page.getByLabel('Receptnamn').fill('Ny pasta');
  await button(page, 'Spara recept').click();
  await expect(page.getByRole('heading', { name: 'Ny pasta' })).toBeVisible();
  await page.goto(system.url + week);
  await expect(monday.getByText('Pasta', { exact: true })).toBeVisible();
  await monday.getByRole('button', { name: 'Laga middag' }).click();
  await expect(monday.getByText('600 g', { exact: true })).toBeVisible();
  await monday.getByRole('button', { name: 'Ändra middag' }).click();
  await page.getByLabel('Ändring').selectOption('refresh');
  await button(page, 'Spara middag').click();
  await expect(monday.getByText('Ny pasta')).toBeVisible();
  await expect(
    page
      .getByRole('article', { name: 'torsdag 2 januari' })
      .getByText('Pasta', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Nästa vecka', exact: true }).click();
  await expect(page).toHaveURL(system.url + path + '/week/2025-01-06');
  await expect(page.getByText('7 lediga dagar')).toBeVisible();
  await button(page, 'Planera middag').first().click();
  await page.getByLabel('Visa recept').selectOption('recent');
  await page.getByLabel('Välj recept').selectOption({ label: 'Ny pasta' });
  await button(page, 'Spara middag').click();
  await button(page, 'Ändra middag').click();
  await page.getByLabel('Ändring').selectOption('replace');
  await page.getByLabel('Typ av middag').selectOption('leftovers');
  await button(page, 'Spara middag').click();
  await expect(page.getByText('Rester', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Föregående vecka' }).click();
  await expect(monday.getByText('Ny pasta')).toBeVisible();
});
test('recovers failed week reads and edits, moves and removes free-text meals without stale overwrites', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'week@example.test');
  const path = work(u.personalWorkspaceId),
    week = path + '/week/2024-12-30';
  const apiPath = '/api' + path + '/weeks/2024-12-30';
  await page.route(
    '**' + apiPath,
    (r) => r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await page.goto(system.url + week);
  await button(page, 'Försök igen').click();
  const monday = page.getByRole('article', { name: 'måndag 30 december' });
  const tuesday = page.getByRole('article', { name: 'tisdag 31 december' });
  await monday.getByRole('button', { name: 'Planera middag' }).click();
  await page.getByLabel('Typ av middag').selectOption('text');
  await page.getByLabel('Maträtt').fill('Risotto');
  await command(page, system.url, apiPath, {
    action: 'out',
    title: 'Bistro',
    expected: null,
    date: '2024-12-30',
    servings: 2,
  });
  await button(page, 'Spara middag').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Maträtt')).toHaveValue('Risotto');
  await button(page, 'Hämta senaste version').click();
  await expect(monday.getByText(/Bistro/)).toBeVisible();
  await monday.getByRole('button', { name: 'Ändra middag' }).click();
  await page.getByLabel('Ändring').selectOption('move');
  await page.getByLabel('Till datum').fill('2024-12-31');
  await button(page, 'Spara middag').click();
  await expect(tuesday.getByText(/Bistro/)).toBeVisible();
  await tuesday.getByRole('button', { name: 'Ändra middag' }).click();
  await page.getByLabel('Ändring').selectOption('remove');
  await button(page, 'Ta bort middag').click();
  await expect(page.getByText('7 lediga dagar')).toBeVisible();
});
test('combines confirmed identities across recipes and keeps meal sources during a calendar outage', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'portions@example.test');
  const path = work(u.personalWorkspaceId);
  const week = '2026-12-28';
  for (const [title, quantity, unit, date] of [
    ['Soppa', '500', 'g', '2026-12-28'],
    ['Gryta', '0.5', 'kg', '2027-01-02'],
  ] as const) {
    const recipe = await command(page, system.url, '/api' + path + '/recipes', {
      id: crypto.randomUUID(),
      title,
      description: '',
      source: '',
      prep: 10,
      cook: 30,
      servings: 4,
      categories: [],
      tags: [],
      ingredients: [
        {
          name: 'Tomater',
          shoppingName: 'Krossade tomater',
          quantity,
          unit,
          category: 'Skafferi',
          preparation: '',
          note: '',
          optional: false,
        },
      ],
      steps: ['Koka upp.'],
    });
    await command(page, system.url, '/api' + path + '/weeks/' + week, {
      action: 'recipe',
      date,
      expected: null,
      servings: 4,
      recipeId: recipe.id,
      recipeVersion: 1,
    });
  }
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/week/' + week,
  );
  await page.route(
    '**/calendar/view?**',
    (r) => r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await page.getByRole('link', { name: 'Mat för veckan', exact: true }).click();
  await expect(page).toHaveURL(system.url + path + '/week/' + week);
  await expect(page.getByRole('alert')).toContainText(
    'Kalendern kunde inte läsas.',
  );
  await page.getByText('Krossade tomater', { exact: true }).click();
  await expect(page.getByText('1 kg', { exact: true })).toBeVisible();
  await expect(
    page.getByText(/måndag 28 december · Soppa · Tomater 500 g/),
  ).toBeVisible();
  await expect(
    page.getByText(/lördag 2 januari · Gryta · Tomater 0,5 kg/),
  ).toBeVisible();
  await button(page, 'Försök igen').click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await check(page);
  const shopping = () =>
    page.getByRole('link', { name: 'Inköpslista', exact: true }).click();
  const menu = () =>
    page.getByRole('link', { name: 'Mat för veckan', exact: true }).click();
  await shopping();
  const tomatoes = (amount: string) =>
    page.getByRole('checkbox', {
      name: 'Krossade tomater ' + amount,
      exact: true,
    });
  await expect(tomatoes('1 kg')).toBeVisible();
  await page.getByLabel('Vara', { exact: true }).fill('Extra tomater');
  await page.getByText('Mängd och kategori', { exact: true }).click();
  await page.getByLabel('Mängd', { exact: true }).fill('100');
  await page.getByLabel('Enhet', { exact: true }).selectOption('g');
  await page
    .getByLabel('Gemensamt inköpsnamn', { exact: true })
    .fill('Krossade tomater');
  await button(page, 'Lägg till').click();
  await tomatoes('1,1 kg').click();
  await expect(button(page, 'Ångra')).toBeEnabled();
  await menu();
  await button(page, 'Ändra middag').first().click();
  await page.getByLabel('Portioner').fill('8');
  await button(page, 'Spara middag').click();
  await expect(page.getByText('1,5 kg', { exact: true })).toBeVisible();
  await shopping();
  await expect(tomatoes('1,6 kg')).toBeVisible();
  await expect(tomatoes('1,6 kg')).not.toBeChecked();
  await menu();
  await button(page, 'Ändra middag').first().click();
  await page.getByLabel('Ändring').selectOption('remove');
  await button(page, 'Ta bort middag').click();
  await expect(page.getByText('6 lediga dagar')).toBeVisible();
  await shopping();
  await expect(tomatoes('600 g')).toBeVisible();
  await button(page, 'Mer om Krossade tomater').click();
  await expect(
    page.getByText(/Eget tillägg · Extra tomater 100 g/),
  ).toBeVisible();
  await expect(page.getByText(/Gryta · Tomater 0,5 kg/)).toBeVisible();
});

test('shops for scaled dinners and keeps extra groceries when a meal changes or is removed', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'shop@example.test');
  const path = work(u.personalWorkspaceId);
  await page.goto(system.url + path);
  await draft(page, 'Pasta med tomat');
  await page.getByText('Inköpskategori och anteckningar').first().click();
  await page.getByLabel('Gemensamt inköpsnamn 1').fill('Pasta');
  await button(page, 'Spara recept').click();
  await page.getByRole('link', { name: 'Mat för veckan', exact: true }).click();
  await button(page, 'Planera middag').first().click();
  await page.getByLabel('Portioner').fill('2');
  await button(page, 'Spara middag').click();
  await expect(page.getByText('200 g', { exact: true })).toBeVisible();
  const menu = page.url();
  const shop = async () =>
    page.getByRole('link', { name: 'Inköpslista', exact: true }).click();
  await shop();
  const amount = (text: string) =>
    expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  await amount('200 g');
  const pasta = () => page.getByRole('checkbox', { name: /Pasta/ }).first();
  await page.getByLabel('Vara', { exact: true }).fill('Pasta');
  await page.getByText('Mängd och kategori', { exact: true }).click();
  await page.getByLabel('Mängd', { exact: true }).fill('100');
  await page.getByLabel('Enhet', { exact: true }).selectOption('g');
  await page.getByLabel('Gemensamt inköpsnamn', { exact: true }).fill('Pasta');
  await button(page, 'Lägg till').click();
  await amount('300 g');
  await pasta().check();
  await expect(button(page, 'Ångra')).toBeEnabled();
  await page.goto(menu);
  await button(page, 'Ändra middag').click();
  await page.getByLabel('Portioner').fill('6');
  await button(page, 'Spara middag').click();
  await amount('600 g');
  await shop();
  await amount('700 g');
  await expect(pasta()).not.toBeChecked();
  await page.goto(menu);
  await button(page, 'Ändra middag').click();
  await page.getByLabel('Ändring').selectOption('remove');
  await button(page, 'Ta bort middag').click();
  await expect(page.getByText('7 lediga dagar')).toBeVisible();
  await shop();
  await amount('100 g');
  await expect(page.getByText('1 vara kvar')).toBeVisible();
  await page.getByLabel('Vara', { exact: true }).fill('Diskmedel');
  await page.getByLabel('Vara', { exact: true }).press('Enter');
  await expect(page.getByText('2 varor kvar')).toBeVisible();
  await page.getByLabel('Sök i listan').fill('Disk');
  await expect(pasta()).toHaveCount(0);
  await page.getByLabel('Sök i listan').fill('');
  await button(page, 'Mer om Diskmedel').click();
  await button(page, 'Redigera vara').click();
  await page
    .getByLabel('Mängd', { exact: true })
    .filter({ visible: true })
    .fill('2');
  await page
    .getByLabel('Enhet', { exact: true })
    .filter({ visible: true })
    .selectOption('piece');
  await page
    .getByLabel('Inköpskategori', { exact: true })
    .filter({ visible: true })
    .fill('Hushåll');
  await button(page, 'Spara vara').click();
  await amount('2 st');
  await expect(page.getByRole('heading', { name: 'Hushåll' })).toBeVisible();
  await pasta().press('Space');
  await button(page, 'Ångra').click();
  await expect(pasta()).not.toBeChecked();
  await button(page, 'Mer om Pasta').click();
  await button(page, 'Finns hemma').click();
  await expect(
    page.getByRole('heading', { name: 'Finns hemma' }),
  ).toBeVisible();
  await check(page);
  await page.screenshot({
    path: info.outputPath('shopping.png'),
    fullPage: true,
  });
  await page.getByRole('checkbox', { name: /Diskmedel/ }).check();
  await button(page, 'Rensa köpta').click();
  await button(page, 'Bekräfta rensning').click();
  await expect(page.getByRole('checkbox', { name: /Diskmedel/ })).toHaveCount(
    0,
  );
  await page.reload();
  await expect(page.getByText('0 varor kvar')).toBeVisible();
  await expect(pasta()).toBeChecked();
  await page.getByRole('link', { name: 'Nästa vecka' }).click();
  await expect(page.getByText('Listan är tom.')).toBeVisible();
});
test('adds a saved recipe directly, retains a failed manual draft and rolls back a failed check before reconnect', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'shopping-errors@example.test');
  const path = work(u.personalWorkspaceId);
  await page.goto(system.url + path);
  await draft(page, 'Snabbpasta');
  await button(page, 'Spara recept').click();
  await page.getByRole('link', { name: 'Lägg i inköpslistan' }).click();
  await expect(button(page, 'Lägg till ingredienser')).toBeVisible();
  await page.getByLabel('Portioner').fill('2');
  await button(page, 'Lägg till ingredienser').click();
  await expect(page.getByText('200 g', { exact: true })).toBeVisible();
  const failOnce = async (persist = false) => {
    const path = '**/food/shopping/*';
    const intercept = async (route: Route) => {
      if (route.request().method() !== 'POST') return route.continue();
      if (persist) {
        expect((await route.fetch()).ok()).toBe(true);
        await route.abort();
      } else
        await route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
      await page.unroute(path, intercept);
    };
    await page.route(path, intercept);
  };
  await failOnce(true);
  await page.getByLabel('Vara', { exact: true }).fill('Bröd');
  await button(page, 'Lägg till').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Vara', { exact: true })).toHaveValue('Bröd');
  await page.getByRole('checkbox', { name: 'Salt' }).click();
  await expect(button(page, 'Ångra')).toBeEnabled();
  await button(page, 'Lägg till').click();
  const bread = page.getByRole('checkbox', { name: /Bröd/ });
  await expect(page.getByLabel('Vara', { exact: true })).toHaveValue('');
  await expect(bread).toHaveCount(1);
  await expect(bread).toBeVisible();
  await failOnce();
  await bread.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(bread).not.toBeChecked();
  await page.context().setOffline(true);
  await expect(page.getByText(/Du är offline/)).toBeVisible();
  await expect(bread).toBeDisabled();
  await page.context().setOffline(false);
  await expect(bread).toBeEnabled();
  await bread.check();
  await expect(button(page, 'Ångra')).toBeEnabled();
});
test('shopping restores purchased on undo', async ({ page, system }) => {
  const u = await login(page, system.url, 'shopundo@example.test');
  await page.goto(system.url + work(u.personalWorkspaceId) + '/shopping');
  await page.getByLabel('Vara', { exact: true }).fill('Te');
  await button(page, 'Lägg till').click();
  const tea = page.getByRole('checkbox', { name: 'Te', exact: true });
  const jump = button(page, 'Till varorna');
  await expect(jump).toBeVisible();
  await jump.press('Enter');
  await expect(tea).toBeFocused();
  await expect(tea).toBeInViewport({ ratio: 1 });
  await tea.press('Space');
  await expect(button(page, 'Ångra')).toBeEnabled();
  await button(page, 'Mer om Te').click();
  await button(page, 'Finns hemma').click();
  await expect(
    page.getByRole('heading', { name: 'Finns hemma' }),
  ).toBeVisible();
  await button(page, 'Ångra').click();
  await expect.soft(page.getByRole('heading', { name: 'Köpta' })).toBeVisible();
  await expect
    .soft(page.getByRole('checkbox', { name: 'Te', exact: true }))
    .toBeChecked();
});
test('shopping preserves an edit across unrelated changes and offers explicit reload after a conflict', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'shopedit@example.test');
  const path = work(u.personalWorkspaceId) + '/shopping/2026-12-21';
  const add = (name: string) => ({
    name,
    category: 'Övrigt',
    quantity: null,
    unit: null,
  });
  const save = (value: object) =>
    command(page, system.url, '/api' + path, {
      requestId: crypto.randomUUID(),
      ...value,
    });
  const tea = (await save({ action: 'add', item: add('Te') })).additions[0];
  await save({ action: 'add', item: add('Mjölk') });
  await page.goto(system.url + path);
  await button(page, 'Mer om Te').click();
  await button(page, 'Redigera vara').click();
  const field = page.getByRole('textbox', { name: 'Vara', exact: true });
  await field.fill('Grönt te');
  await page.getByRole('checkbox', { name: 'Mjölk' }).click();
  await expect(button(page, 'Ångra')).toBeEnabled();
  await expect(field).toHaveValue('Grönt te');
  await save({
    action: 'edit',
    id: tea.id,
    expected: tea.revision,
    item: add('Svart te'),
  });
  await button(page, 'Spara vara').click();
  await expect(button(page, 'Läs in senaste varan')).toBeVisible();
  await expect(field).toHaveValue('Grönt te');
  await button(page, 'Läs in senaste varan').click();
  await expect(field).toHaveValue('Svart te');
  await field.fill('Vitt te');
  await button(page, 'Spara vara').click();
  await expect(page.getByRole('checkbox', { name: 'Vitt te' })).toBeVisible();
});
test('shopping lets a keyboard user remove hidden additions after clearing', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'shopclear@example.test');
  await page.goto(system.url + work(u.personalWorkspaceId) + '/shopping');
  await page.getByLabel('Vara', { exact: true }).fill('Tvål');
  await button(page, 'Lägg till').click();
  await page.getByRole('checkbox', { name: 'Tvål' }).click();
  await button(page, 'Rensa köpta').click();
  await button(page, 'Bekräfta rensning').click();
  await page.getByText('Dolda tillägg').press('Enter');
  await button(page, 'Ta bort tillägg').press('Enter');
  await expect(page.getByText(/Tvål · Tillägget/)).toBeFocused();
  await button(page, 'Bekräfta borttagning').click();
  await expect(page.getByText('Dolda tillägg')).toHaveCount(0);
});
test('shopping assignment is shared by the list, calendar, tasks and overview and keeps the selected week', async ({
  page,
  system,
  browser,
}, info) => {
  const alex = await login(page, system.url, 'alex@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Matlaget',
  });
  const other = await browser.newContext();
  try {
    const b = await other.newPage();
    const bea = await login(b, system.url, 'bea@example.test');
    const invite = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'bea@example.test' },
    );
    await command(
      b,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    await page.goto(system.url + '/food');
    await page.getByRole('link', { name: 'Inköpslista', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Inköpslista' }),
    ).toBeVisible();
    const path = new URL(page.url()).pathname.split('/food/')[0]!;
    const shopping = system.url + path + '/food/shopping/2026-12-28';
    await page.goto(shopping);
    await expect(button(page, 'Planera inköp')).toBeVisible();
    await button(page, 'Planera inköp').press('Enter');
    const who = page.getByLabel('Vem handlar?');
    await expect(who).toBeFocused();
    await who.selectOption(bea.id);
    await page.getByLabel('Inköpsdatum').fill('2026-12-27');
    await check(page);
    await button(page, 'Spara inköp').click();
    await expect(button(page, 'Ändra inköp')).toBeVisible();
    await b.goto(shopping);
    await button(b, 'Ändra inköp').click();
    await expect(b.getByLabel('Vem handlar?')).toHaveValue(bea.id);
    await expect(b.getByLabel('Inköpsdatum')).toHaveValue('2026-12-27');
    await b.getByLabel('Vem handlar?').selectOption(alex.id);
    await b.getByLabel('Inköpsdatum').fill('2027-01-02');
    await button(b, 'Spara inköp').click();
    await expect(button(b, 'Ändra inköp')).toBeVisible();
    const calendar = page.getByRole('link', { name: 'Visa i kalendern' });
    await expect(calendar).toHaveAttribute('href', /2027-01-02/, {
      timeout: 10000,
    });
    await page.screenshot({
      path: info.outputPath('shopping-task.png'),
      fullPage: true,
    });
    await calendar.click();
    const task = page.getByRole('link', { name: 'Uppgift: Handla mat' });
    await expect(task).toHaveCount(1);
    await task.click();
    await expect(page.getByText('Handla mat', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Ansvarig: alex')).toBeVisible();
    await page.goto(system.url + '/overview/' + path.split('/').pop());
    const trip = page.getByRole('link', {
      name: /Handla mat.*alex.*2027-01-02/,
    });
    await expect(trip).toBeVisible();
    await check(page);
    await trip.click();
    await expect(page).toHaveURL(shopping);
    await page.goto(system.url + '/overview/' + alex.personalWorkspaceId);
    await expect(
      page.getByRole('region', { name: 'Uppgifter och projekt' }),
    ).toBeVisible();
    await expect(page.getByText(/Handla mat/)).toHaveCount(0);
  } finally {
    await other.close();
  }
});

test('dashboard plans and changes dinner, cooks a snapshot, adds groceries and checks off with rollback', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'dashboard@example.test');
  const path = work(u.personalWorkspaceId);
  await page.goto(system.url + path);
  await draft(page, 'Kvällspasta');
  await button(page, 'Spara recept').click();
  await expect(page.getByText('400 g', { exact: true })).toBeVisible();
  const url = system.url + '/overview/' + u.personalWorkspaceId;
  await page.goto(url);
  const panel = page.getByRole('region', { name: 'Mat & inköp', exact: true });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('7 lediga dagar')).toBeVisible();
  await button(page, 'Planera middag').press('Enter');
  await page
    .getByLabel('Välj recept', { exact: true })
    .selectOption({ label: 'Kvällspasta' });
  await page.getByLabel('Portioner', { exact: true }).fill('2');
  await button(page, 'Spara middag').click();
  await expect(panel.getByText('6 lediga dagar')).toBeVisible();
  await expect(panel.getByText(/Förberedelse 10 min/)).toBeVisible();
  const pasta = panel.getByRole('checkbox', { name: /Pasta 200 g/ });
  await expect(pasta).toBeVisible();
  await button(page, 'Visa recept').click();
  await expect(panel.getByText('Koka pastan.')).toBeVisible();
  await button(page, 'Stäng receptet').click();
  await button(page, 'Ändra middag').click();
  await page.getByLabel('Portioner', { exact: true }).fill('6');
  await button(page, 'Spara middag').click();
  await expect(
    panel.getByRole('checkbox', { name: /Pasta 600 g/ }),
  ).toBeVisible();
  await panel.getByLabel('Vara', { exact: true }).fill('Kaffe');
  await panel.getByLabel('Vara', { exact: true }).press('Enter');
  const coffee = panel.getByRole('checkbox', { name: 'Kaffe', exact: true });
  await expect(coffee).toBeVisible();
  await page.route(
    '**/food/shopping/*',
    (route) => route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await coffee.click();
  await expect(panel.getByRole('alert')).toBeVisible();
  await expect(coffee).not.toBeChecked();
  await coffee.press('Space');
  await expect(panel.getByText('2 varor kvar')).toBeVisible();
  await expect(coffee).toHaveCount(0);
  await panel
    .getByRole('button', { name: /^Planera middag / })
    .first()
    .click();
  await page.getByLabel('Typ av middag').selectOption('leftovers');
  await button(page, 'Spara middag').click();
  await expect(panel.getByText('5 lediga dagar')).toBeVisible();
  await expect(panel.getByText('Rester', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(url);
  await check(page);
  await panel.screenshot({ path: info.outputPath('food-dashboard.png') });
  await panel.getByRole('link', { name: 'Öppna inköpslistan' }).click();
  await expect(page.getByRole('checkbox', { name: 'Kaffe' })).toBeChecked();
  const { asOf, currentWeek } = await (
    await page.request.get(
      system.url +
        '/api/workspaces/' +
        u.personalWorkspaceId +
        '/weekly/context',
    )
  ).json();
  for (const view of ['day', 'month', 'week']) {
    await page.goto(
      system.url +
        '/workspaces/' +
        u.personalWorkspaceId +
        '/calendar?date=' +
        asOf +
        '&view=' +
        view,
    );
    const link = page.getByRole('link', { name: 'Middag · Kvällspasta' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', path + '/week/' + currentWeek);
    if (view === 'week')
      await expect(page.getByText('Visa tider och deltagare')).toHaveCount(0);
  }
  await page.getByRole('link', { name: 'Middag · Kvällspasta' }).click();
  await expect(page.getByText('600 g', { exact: true })).toBeVisible();
});
test('dashboard targets only the chosen workspace, recovers from a read failure and clears revoked group content', async ({
  page,
  browser,
  system,
}) => {
  const u = await login(page, system.url, 'private@example.test');
  const other = await browser.newContext();
  try {
    const b = await other.newPage();
    await login(b, system.url, 'partner@example.test');
    const g = await command(b, system.url, '/api/groups', { name: 'Köket' });
    const invite = await command(
      b,
      system.url,
      '/api/groups/' + g.id + '/invitations',
      { email: 'private@example.test' },
    );
    await command(
      page,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const group = (
      await (await b.request.get(system.url + '/api/groups/' + g.id)).json()
    ).workspaceId;
    const { currentWeek } = await (
      await page.request.get(
        system.url +
          '/api/workspaces/' +
          u.personalWorkspaceId +
          '/weekly/context',
      )
    ).json();
    await command(
      page,
      system.url,
      '/api' + work(u.personalWorkspaceId) + '/shopping/' + currentWeek,
      {
        action: 'add',
        requestId: crypto.randomUUID(),
        item: {
          name: 'Privat vara',
          category: 'Övrigt',
          quantity: null,
          unit: null,
        },
      },
    );
    await page.route(
      '**/food/dashboard',
      (route) => route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
      { times: 1 },
    );
    await page.goto(system.url + '/overview');
    const panel = page.getByRole('region', {
      name: 'Mat & inköp',
      exact: true,
    });
    await expect(panel.getByRole('alert')).toBeVisible();
    await panel.getByRole('button', { name: 'Försök igen' }).click();
    await expect(panel.getByText('Listan är tom.')).toBeVisible();
    await expect(panel.getByText('Privat vara')).toHaveCount(0);
    await panel.getByLabel('Vara', { exact: true }).fill('Gemensam frukt');
    await panel.getByLabel('Vara', { exact: true }).press('Enter');
    await expect(panel.getByText('Gemensam frukt')).toBeVisible();
    await b.goto(system.url + '/overview/' + group);
    const shared = b.getByRole('region', { name: 'Mat & inköp', exact: true });
    await expect(shared.getByText('Gemensam frukt')).toBeVisible();
    await expect(shared.getByText('Privat vara')).toHaveCount(0);
    expect(
      (
        await b.request.get(
          system.url + '/api' + work(u.personalWorkspaceId) + '/dashboard',
        )
      ).status(),
    ).toBe(404);
    await command(page, system.url, '/api/groups', { name: 'Vänner' });
    await page.reload();
    await expect(panel.getByLabel('Arbetsyta för mat')).toHaveValue('');
    await expect(panel.getByText('Gemensam frukt')).toHaveCount(0);
    await panel.getByLabel('Arbetsyta för mat').selectOption(group);
    await expect(panel.getByText('Gemensam frukt')).toBeVisible();
    await panel.getByLabel('Vara', { exact: true }).fill('Utkast');
    await panel
      .getByLabel('Arbetsyta för mat')
      .selectOption(u.personalWorkspaceId);
    await expect(panel.getByText('Privat vara')).toBeVisible();
    await expect(panel.getByLabel('Vara', { exact: true })).toHaveValue('');
    await panel.getByLabel('Arbetsyta för mat').selectOption(group);
    await expect(panel.getByText('Gemensam frukt')).toBeVisible();
    await command(
      b,
      system.url,
      '/api/groups/' + g.id + '/members/' + u.id,
      {},
      'DELETE',
    );
    await expect(page.getByText('Gemensam frukt')).toHaveCount(0, {
      timeout: 18000,
    });
    await expect(page.getByText('Köket', { exact: true })).toHaveCount(0, {
      timeout: 10000,
    });
  } finally {
    await other.close();
  }
});
test('dashboard keeps drafts on revalidation and cannot silently replace a concurrent dinner', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'draft@example.test');
  const id = u.personalWorkspaceId;
  const overview = '/api/overview/' + id;
  await page.goto(system.url + '/overview/' + id);
  const panel = page.getByRole('region', { name: 'Mat & inköp', exact: true });
  const item = panel.getByLabel('Vara', { exact: true });
  await item.fill('Mjölk');
  await button(page, 'Planera middag').click();
  const dish = panel.getByLabel('Maträtt', { exact: true });
  await dish.fill('Soppa');
  const { asOf, currentWeek } = await (
    await page.request.get(
      system.url + '/api/workspaces/' + id + '/weekly/context',
    )
  ).json();
  await command(page, system.url, '/api' + work(id) + '/weeks/' + currentWeek, {
    action: 'text',
    title: 'Konkurrerande rätt',
    date: asOf,
    expected: null,
    servings: 3,
  });
  const response = page.waitForResponse((r) => r.url().endsWith(overview));
  await page.evaluate(() =>
    window.dispatchEvent(new Event('visibilitychange')),
  );
  await response;
  await expect(item).toHaveValue('Mjölk');
  await expect(dish).toHaveValue('Soppa');
  await button(page, 'Spara middag').click();
  await expect(panel.getByRole('alert')).toContainText(
    'Middagen eller receptet har ändrats',
  );
  await expect(dish).toHaveValue('Soppa');
  await button(page, 'Avbryt').click();
  await expect(panel.getByText('Konkurrerande rätt').first()).toBeVisible();
});

test('shopping keeps item details opened while an undo response is pending', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'delayedundo@example.test');
  await page.goto(system.url + work(u.personalWorkspaceId) + '/shopping');
  await page.getByLabel('Vara', { exact: true }).fill('Pasta');
  await button(page, 'Lägg till').click();
  const pasta = page.getByRole('checkbox', { name: 'Pasta', exact: true });
  await pasta.check();
  await expect(button(page, 'Ångra')).toBeEnabled();
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/food/shopping/*', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch();
    await hold;
    await route.fulfill({ response });
  });
  const more = button(page, 'Mer om Pasta');
  try {
    await button(page, 'Ångra').click();
    await expect(pasta).not.toBeChecked();
    await expect(pasta).toBeDisabled();
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
  } finally {
    release();
  }
  await expect(pasta).toBeEnabled();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(button(page, 'Finns hemma')).toBeEnabled();
});
