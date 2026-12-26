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

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
async function checkPage(page: Page) {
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
async function household(page: Page, base: string, name: string) {
  const group = await command(page, base, '/api/groups', { name });
  return (
    await (await page.request.get(base + '/api/groups/' + group.id)).json()
  ).workspaceId as string;
}
test('chooses a household explicitly, saves a vision and sees one linked activity in the calendar and year', async ({
  page,
  system,
}, info) => {
  const base = system.url;
  const me = await login(page, base, 'alex@example.test');
  const solo = base + '/workspaces/' + me.personalWorkspaceId + '/family';
  await page.goto(solo);
  await expect(
    page.getByRole('heading', { name: 'Familjen', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Skapa en grupp' }),
  ).toHaveAttribute('href', '/groups');
  await expect(button(page, 'Planera en aktivitet')).toHaveCount(0);
  const id = await household(page, base, 'Hemma');
  const second = await household(page, base, 'Stugan');
  const root = base + '/workspaces/' + id;
  const api = '/api/workspaces/' + id;
  const project = await command(page, base, api + '/projects', {
    title: 'Boka stuga',
  });
  await page.goto(solo);
  await page.getByRole('link', { name: 'Hemma', exact: true }).click();
  await expect(page).toHaveURL(root + '/family');
  await button(page, 'Skriv familjevision').press('Enter');
  await page
    .getByLabel('Vår familjevision', { exact: true })
    .fill('Tid för upptäckter');
  await button(page, 'Spara vision').click();
  await expect(
    page.getByText('Tid för upptäckter', { exact: true }),
  ).toBeVisible();
  await button(page, 'Planera en aktivitet').click();
  await page.getByLabel('Vad vill ni göra?').fill('Paddla i juni');
  await page.getByLabel('Typ av aktivitet').selectOption('experience');
  await page.getByLabel('Första dag', { exact: true }).fill('2027-06-08');
  await page.getByLabel('Koppla till projekt').selectOption(project.id);
  await button(page, 'Spara i familjens kalender').click();
  const card = page.getByRole('article', { name: 'Paddla i juni' });
  await expect(card).toBeVisible();
  await expect(card.getByRole('link', { name: 'Boka stuga' })).toHaveAttribute(
    'href',
    '/workspaces/' + id + '/projects/' + project.id,
  );
  await card.getByRole('button', { name: 'Lägg till minne' }).click();
  await card.getByLabel('Det vi vill minnas').fill('Hägern i vassen');
  await button(page, 'Spara ändringar').click();
  await page.reload();
  await expect(card).toContainText('Hägern i vassen');
  await checkPage(page);
  await page.screenshot({
    path: info.outputPath('family.png'),
    fullPage: true,
  });
  await card.getByRole('link', { name: 'Visa i kalendern' }).click();
  await expect(page.locator('main')).toContainText('Paddla i juni');
  await expect(page.locator('main')).not.toContainText('Hägern i vassen');
  await page.goto(root + '/family');
  await card.getByRole('link', { name: 'Årshjul 2027' }).click();
  await expect(page).toHaveURL(root + '/year/2027');
  await expect(page.locator('main')).toContainText('Paddla i juni');
  await expect(page.locator('main')).not.toContainText('Hägern i vassen');
  await command(page, base, api + '/plans/2027', {
    timeZone: 'Europe/Stockholm',
    vision: '',
    theme: 'Sommar',
    priorities: '',
    more: '',
    less: '',
    quarters: [1, 2, 3, 4].map((quarter) => ({
      quarter,
      theme: '',
      priorities: '',
    })),
  });
  await page.reload();
  await page.getByRole('button', { name: /Juni.*1 familjeaktivitet/ }).click();
  await expect(
    page.getByRole('region', { name: 'Familjen i juni' }),
  ).toContainText('Paddla i juni');
  await page.goto(base + '/workspaces/' + second + '/family');
  await expect(button(page, 'Planera en aktivitet')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(
    /Paddla i juni|Tid för upptäckter|Hägern/,
  );
  await page.goto(root + '/family');
  await card.getByRole('button', { name: 'Ta bort från Familjen' }).click();
  await button(page, 'Ta bort koppling och minne').click();
  await expect(card).toHaveCount(0);
  const actual = await (
    await page.request.get(
      base + api + '/calendar/view?from=2027-06-08&to=2027-06-09',
    )
  ).json();
  expect(actual.events).toHaveLength(1);
});
test('uses the group parenting exercise, links an existing event and hides the family on access denial', async ({
  page,
  system,
}) => {
  const base = system.url;
  await login(page, base, 'alex@example.test');
  const id = await household(page, base, 'Vardagen');
  const path = '/api/workspaces/' + id;
  const url = base + '/workspaces/' + id + '/family';
  const event = await command(page, base, path + '/calendar/events', {
    title: 'Julbak',
    description: '',
    location: '',
    category: 'activity',
    participantIds: [],
    kind: 'all_day',
    startDate: '2026-12-09',
    endDate: '2026-12-10',
  });
  await page.goto(url);
  await page
    .getByRole('link', { name: 'Reflektera om vårt föräldraskap' })
    .click();
  await page
    .getByLabel('Vilka värderingar ska märkas hemma? · egna ord')
    .fill('Vi lyssnar på varandra');
  await button(page, 'Nästa steg').click();
  await button(page, 'Nästa steg').click();
  await page.getByLabel('Jag vill spara för hela gruppen Vardagen').check();
  await button(page, 'Slutför reflektionen').click();
  await expect(button(page, 'Till övningarna')).toBeVisible();
  await page.goto(url);
  await expect(page.getByText('Vi lyssnar på varandra')).toBeVisible();
  await button(page, 'Hämta från kalendern').click();
  await page.getByLabel('Välj dag').fill('2026-12-09');
  await page.getByLabel('Välj aktivitet').selectOption(event.id);
  await page.getByLabel('Typ av aktivitet').selectOption('tradition');
  await button(page, 'Visa i Familjen').click();
  const card = page.getByRole('article', { name: 'Julbak' });
  await expect(card).toContainText('Tradition');
  await card.getByRole('button', { name: 'Lägg till minne' }).click();
  await page.getByLabel('Det vi vill minnas').fill('Opublicerat');
  await page.route('**' + path + '/family', (route) =>
    route.fulfill({ status: 404, json: { code: 'NOT_FOUND' } }),
  );
  await button(page, 'Uppdatera Familjen').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(
    'Vi lyssnar på varandra',
  );
  await expect(page.locator('main textarea')).toHaveCount(0);
});

test('opens the chosen occasion in either year and explains the family markers', async ({
  page,
  system,
}) => {
  const base = system.url;
  await login(page, base, 'alex@example.test');
  const id = await household(page, base, 'Hemma');
  const root = base + '/workspaces/' + id,
    api = '/api/workspaces/' + id;
  for (const [title, startDate, lastDate] of [
    ['Bad', '2027-07-07', '2027-07-08'],
    ['Nyår', '2027-12-31', '2028-01-02'],
  ]) {
    await command(page, base, api + '/family', {
      requestId: crypto.randomUUID(),
      title,
      startDate,
      lastDate,
      projectId: null,
      kind: 'tradition',
    });
  }
  for (const year of [2027, 2028]) {
    await command(page, base, api + '/plans/' + year, {
      timeZone: 'Europe/Stockholm',
      vision: '',
      theme: 'Lugn',
      priorities: '',
      more: '',
      less: '',
      quarters: [1, 2, 3, 4].map((quarter) => ({
        quarter,
        theme: '',
        priorities: '',
      })),
    });
    await page.goto(root + '/family');
    await page
      .getByRole('article', { name: 'Nyår' })
      .getByRole('link', { name: 'Årshjul ' + year })
      .click();
    await expect(
      page.getByRole('region', {
        name: 'Familjen i ' + (year === 2027 ? 'december' : 'januari'),
      }),
    ).toContainText('Nyår', { timeout: 3000 });
    await expect(page.getByText(/Pricken visar/)).toBeVisible();
    await checkPage(page);
  }
});
