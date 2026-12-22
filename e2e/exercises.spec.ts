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
test('resumes a private mission, records reflection, and only updates the compass after confirmation', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'alice@example.test');
  const path = '/workspaces/' + u.personalWorkspaceId + '/compass';
  await command(page, system.url, '/api' + path, {
    kind: 'mission',
    title: 'Första riktningen',
    principles: 'Bevara detta',
  });
  await page.goto(system.url + path);
  await page.getByRole('link', { name: 'Guidade övningar' }).press('Enter');
  await expect(button(page, 'Utforska livsuppdrag')).toBeVisible();
  await page.screenshot({ path: info.outputPath('exercises.png') });
  await checkPage(page);
  await button(page, 'Utforska livsuppdrag').click();
  await page.getByLabel('Vilken människa vill jag vara?').fill('Närvarande');
  await button(page, 'Spara och pausa').press('Enter');
  await expect(button(page, 'Fortsätt med livsuppdrag')).toBeVisible();
  await page.reload();
  await button(page, 'Fortsätt med livsuppdrag').click();
  await expect(page.getByLabel('Vilken människa vill jag vara?')).toHaveValue(
    'Närvarande',
  );
  await button(page, 'Nästa steg').click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Tid för varandra');
  await page
    .getByLabel('Mitt livsuppdrag', { exact: true })
    .fill('Jag lyssnar först.');
  await button(page, 'Nästa steg').click();
  await page.getByLabel('Nästa lilla steg').fill('Ring en vän');
  await button(page, 'Slutför övningen').click();
  await expect(page.getByText('Ring en vän', { exact: true })).toBeVisible();
  const mission = async () =>
    (
      await (
        await page.request.get(
          system.url + '/api/workspaces/' + u.personalWorkspaceId + '/mission',
        )
      ).json()
    ).mission;
  expect((await mission()).title).toBe('Första riktningen');
  await button(page, 'Uppdatera livsuppdrag').click();
  await expect(
    page.getByText('Första riktningen', { exact: true }),
  ).toBeVisible();
  await button(page, 'Bekräfta ändring').click();
  await expect(page.getByText('Sparat i Livskompassen.')).toBeVisible();
  expect((await mission()).title).toBe('Tid för varandra');
  await page.reload();
  await page.getByRole('button', { name: /Visa livsuppdrag/ }).click();
  await expect(page.getByText('Närvarande', { exact: true })).toBeVisible();
  await checkPage(page);
});
test('chooses values, publishes just one label, reflects as a group, revokes and creates a custom role', async ({
  page,
  browser,
  system,
}, info) => {
  const second = await browser.newPage();
  try {
    const base = system.url,
      u = await login(page, base, 'alex@example.test');
    await login(second, base, 'sam@example.test');
    const g = await command(page, base, '/api/groups', { name: 'Hemma' });
    const invite = await command(
      page,
      base,
      '/api/groups/' + g.id + '/invitations',
      { email: 'sam@example.test' },
    );
    await command(
      second,
      base,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const { workspaceId } = await (
      await page.request.get(base + '/api/groups/' + g.id)
    ).json();
    const link = (id: string) =>
      base + '/workspaces/' + id + '/compass?exercises=1';
    await page.goto(link(u.personalWorkspaceId));
    await button(page, 'Utforska värderingar').click();
    await button(page, 'Nyfikenhet').click();
    await page.getByLabel('Egen värdering').fill('Omtanke');
    await button(page, 'Lägg till').click();
    await button(page, 'Nästa steg').click();
    await page.getByLabel('Extra viktig för mig').first().check();
    await page
      .getByLabel('Vad betyder det i praktiken?')
      .first()
      .fill('Privat tanke');
    await page
      .getByLabel('Vilket beteende visar det?')
      .first()
      .fill('Ställ en fråga');
    await page.screenshot({ path: info.outputPath('values.png') });
    await checkPage(page);
    await button(page, 'Nästa steg').click();
    await button(page, 'Slutför övningen').click();
    await button(page, 'Lägg till Nyfikenhet i Livskompassen').click();
    await expect(page.getByText('Sparat i Livskompassen.')).toBeVisible();
    await button(page, 'Dela resultat').click();
    await page
      .getByLabel('Välj grupp', { exact: true })
      .selectOption(workspaceId);
    await page.getByLabel('Nyfikenhet', { exact: true }).check();
    await button(page, 'Förhandsvisa').click();
    const preview = page.getByRole('region', { name: 'Förhandsvisning' });
    await expect(preview).not.toContainText('Privat tanke');
    await expect(preview).not.toContainText('Omtanke');
    await button(page, 'Bekräfta och dela').click();
    await expect(page.getByText('Resultatet har delats.')).toBeVisible();
    await second.goto(link(workspaceId));
    await expect(second.getByText('Nyfikenhet', { exact: true })).toBeVisible();
    await expect(second.locator('main')).not.toContainText('Privat tanke');
    await expect(second.locator('main')).not.toContainText('Omtanke');
    await button(second, 'Utforska värderingar').click();
    const discussion = second.getByRole('region', {
      name: 'Delade värderingar',
    });
    await expect(discussion).toContainText('Nyfikenhet');
    await expect(discussion).not.toContainText('Omtanke');
    await button(second, 'Frihet').click();
    await button(second, 'Spara och pausa').click();
    await expect(button(second, 'Fortsätt med värderingar')).toBeVisible();
    await button(second, 'Fortsätt med värderingar').click();
    await button(second, 'Nästa steg').click();
    await second
      .getByLabel('Vad betyder det i praktiken?')
      .fill('Eget utrymme');
    await button(page, 'Till övningarna').click();
    await button(page, 'Återkalla delning').click();
    await expect(button(page, 'Återkalla delning')).toHaveCount(0);
    await button(second, 'Uppdatera delningar').click();
    await expect(discussion).toHaveCount(0);
    await expect(second.getByLabel('Vad betyder det i praktiken?')).toHaveValue(
      'Eget utrymme',
    );
    await button(second, 'Spara och pausa').click();
    await expect(button(second, 'Fortsätt med värderingar')).toBeVisible();
    await second.reload();
    await expect(button(second, 'Fortsätt med värderingar')).toBeVisible();
    await expect(second.locator('main')).not.toContainText('Nyfikenhet');
    await button(page, 'Utforska roller').click();
    await page.getByLabel('Egen roll').fill('Körledare');
    await button(page, 'Lägg till').click();
    await button(page, 'Nästa steg').click();
    await page.getByLabel('Varför är rollen viktig?').fill('Gemenskap');
    await button(page, 'Nästa steg').click();
    await button(page, 'Slutför övningen').click();
    await button(page, 'Lägg till Körledare i Livskompassen').click();
    await expect(page.getByText('Sparat i Livskompassen.')).toBeVisible();
    await page.goto(base + '/workspaces/' + u.personalWorkspaceId + '/compass');
    await expect(
      page.getByRole('article', { name: 'Körledare' }),
    ).toContainText('Gemenskap');
    await expect(
      page.getByRole('article', { name: 'Nyfikenhet' }),
    ).toContainText('Ställ en fråga');
  } finally {
    await second.close();
  }
});

test('keeps unsaved answers on a stale draft and offers an explicit reload', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'resume@example.test');
  const root =
    system.url +
    '/workspaces/' +
    u.personalWorkspaceId +
    '/compass?exercises=1';
  const other = await page.context().newPage();
  try {
    await page.goto(system.url + '/overview/' + u.personalWorkspaceId);
    await page.getByRole('link', { name: 'Guidade övningar' }).click();
    await expect(page).toHaveURL(root);
    await button(page, 'Utforska roller').click();
    await button(page, 'Vän').click();
    await button(page, 'Nästa steg').click();
    await button(page, 'Spara och pausa').click();
    await button(page, 'Fortsätt med roller').click();
    await other.goto(root);
    await button(other, 'Fortsätt med roller').click();
    const label = 'Varför är rollen viktig?';
    await other.getByLabel(label).fill('Svar två');
    await page.getByLabel(label).fill('Svar ett');
    await button(page, 'Spara och pausa').click();
    await expect(button(page, 'Fortsätt med roller')).toBeVisible();
    await button(other, 'Spara och pausa').click();
    await expect(other.getByRole('alert')).toContainText(
      'Utkastet har ändrats',
    );
    await expect(other.getByLabel(label)).toHaveValue('Svar två');
    await button(other, 'Läs in sparade svar').click();
    await button(other, 'Fortsätt med roller').click();
    await expect(other.getByLabel(label)).toHaveValue('Svar ett');
  } finally {
    await other.close();
  }
});
