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
test('compares reciprocal ratings, protects private answers and retains the joint decision after withdrawal', async ({
  page,
  browser,
  system,
}, info) => {
  const second = await browser.newPage();
  try {
    const base = system.url,
      u = await login(page, base, 'alex@example.test');
    const sam = await login(second, base, 'sam@example.test');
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
    const link = (id: string) => base + '/workspaces/' + id + '/relationship';
    for (const [p, person, name, rating] of [
      [page, u, 'sam', '7'],
      [second, sam, 'alex', '4'],
    ] as const) {
      await p.goto(link(person.personalWorkspaceId));
      await expect(
        p.getByRole('heading', { name: 'Vår relation', exact: true }),
      ).toBeVisible();
      await button(p, 'Starta relationshjulet').press('Enter');
      await p.getByLabel('Kommunikation · skattning').selectOption(rating);
      await p.getByLabel('Kommunikation · egna ord').fill('Min egen tanke');
      await button(p, 'Spara och pausa').click();
      await expect(button(p, 'Fortsätt med relationshjulet')).toBeVisible();
      await p.reload();
      await button(p, 'Fortsätt med relationshjulet').click();
      await expect(p.getByLabel('Kommunikation · egna ord')).toHaveValue(
        'Min egen tanke',
      );
      await button(p, 'Nästa steg').click();
      await p.getByLabel('Det jag uppskattar').fill('Våra samtal');
      await button(p, 'Nästa steg').click();
      await p.getByLabel('Ett litet nästa steg').fill('Privat steg');
      await button(p, 'Slutför reflektionen').click();
      await button(p, 'Dela valda svar').click();
      await p.getByLabel('Grupp', { exact: true }).selectOption(workspaceId);
      await p
        .getByLabel('Mottagare', { exact: true })
        .selectOption({ label: name });
      await expect(p.getByRole('checkbox', { checked: true })).toHaveCount(0);
      await expect(
        p.getByLabel('Det jag uppskattar · egna ord'),
      ).not.toBeChecked();
      await p.getByLabel('Kommunikation · skattning').check();
      await button(p, 'Förhandsvisa svar').click();
      const preview = p.getByRole('region', {
        name: 'Förhandsvisning av svar',
      });
      await expect(preview).toContainText(name);
      await expect(preview).not.toContainText(
        /Min egen tanke|Privat steg|Våra samtal/,
      );
      await button(p, 'Bekräfta och dela').click();
      await expect(p.getByText('Dina valda svar har delats.')).toBeVisible();
    }
    await page.goto(link(workspaceId));
    await expect(page.getByRole('table')).toHaveCount(0);
    await button(page, 'Visa delade perspektiv').click();
    const table = page.getByRole('table', { name: 'Era perspektiv' });
    await expect(table).toContainText('Kommunikation');
    await expect(
      table.getByRole('row').filter({ hasText: 'Kommunikation' }),
    ).toContainText(/7.*4/);
    await expect(page.locator('main')).not.toContainText(
      /Min egen tanke|Privat steg|Våra samtal/,
    );
    await expect(page.getByText(/Bara du och den som delade/)).toBeVisible();
    await page.route('**/exercises/direct', (route) => route.abort(), {
      times: 1,
    });
    await button(page, 'Uppdatera delningar').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(table).toHaveCount(0);
    await button(page, 'Försök igen').click();
    await expect(table).toBeVisible();
    await checkPage(page);
    await page.screenshot({
      path: info.outputPath('perspectives.png'),
      fullPage: true,
    });
    await button(page, 'Starta gemensam reflektion').click();
    await expect(page.getByLabel('Kommunikation · skattning')).toHaveValue('');
    await button(page, 'Nästa steg').click();
    await page.getByLabel('Det vi uppskattar').fill('Morgnar ihop');
    await button(page, 'Nästa steg').click();
    await page.getByLabel('Ett litet nästa steg').fill('Frukost på lördag');
    await page.getByLabel('Jag vill spara för hela gruppen Hemma').check();
    await button(page, 'Slutför reflektionen').click();
    await button(page, 'Planera nästa steg').click();
    await page.getByLabel('Skapa som').selectOption('goals');
    await expect(button(page, 'Skapa mål')).toBeDisabled();
    await page.getByLabel('Dela rubriken med hela gruppen Hemma').check();
    await button(page, 'Skapa mål').click();
    await expect(
      page.getByText('Målet är sparat som ett planerat kvalitativt mål.'),
    ).toBeVisible();
    await page.goto(link(workspaceId));
    await button(page, 'Visa delade perspektiv').click();
    await expect(table).toBeVisible();
    await second.goto(link(sam.personalWorkspaceId));
    await button(second, 'Visa delade perspektiv').click();
    await button(second, 'Återkalla delning').click();
    await expect(button(second, 'Återkalla delning')).toHaveCount(0);
    await button(page, 'Uppdatera delningar').click();
    await expect(
      page.getByText('Inga svar har delats med dig här ännu.'),
    ).toBeVisible();
    await expect(table).toHaveCount(0);
    await expect(
      page.getByText('Frukost på lördag', { exact: true }).first(),
    ).toBeVisible();
    await page.goto(base + '/workspaces/' + workspaceId + '/goals');
    await expect(page.locator('main')).toContainText('Frukost på lördag');
    await expect(page.locator('main')).not.toContainText(
      /Privat steg|Min egen tanke|Morgnar ihop/,
    );
  } finally {
    await second.close();
  }
});

test('guides five reflection templates through draft, completion and history', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'alex@example.test');
  const url =
    system.url +
    '/workspaces/' +
    u.personalWorkspaceId +
    '/compass?exercises=1';
  for (const name of [
    'behovsinventering',
    'vårt föräldraskap',
    'mental belastning',
    'mer av och mindre av',
    'årsreflektion',
  ]) {
    await page.goto(url);
    await button(page, 'Utforska ' + name).click();
    await page
      .locator('main textarea')
      .first()
      .fill('Eget svar ' + name);
    await button(page, 'Nästa steg').click();
    await button(page, 'Nästa steg').click();
    await page.getByLabel('Ett litet nästa steg').fill('Prova en sak');
    await button(page, 'Slutför reflektionen').click();
    await expect(page.getByText('Eget svar ' + name)).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Visa ' + name + ' ·' }).click();
    await expect(page.getByText('Eget svar ' + name)).toBeVisible();
    await expect(button(page, 'Planera nästa steg')).toBeVisible();
  }
  await checkPage(page);
});

test('offers one conversation starter at a time and keeps a conflicting joint draft until reload', async ({
  page,
  system,
}) => {
  const base = system.url;
  await login(page, base, 'alex@example.test');
  const g = await command(page, base, '/api/groups', { name: 'Hemma' });
  const { workspaceId } = await (
    await page.request.get(base + '/api/groups/' + g.id)
  ).json();
  await page.goto(base + '/workspaces/' + workspaceId + '/relationship');
  const prompt = page.getByRole('region', { name: 'Samtalsfråga' });
  await expect(prompt).toContainText('När känner du dig som mest sedd av mig?');
  const next = button(page, 'Nästa fråga');
  await next.press('Enter');
  await expect(next).toBeFocused();
  await expect(prompt).toContainText(
    'Vad har du uppskattat hos oss på sistone?',
  );
  await expect(prompt).not.toContainText(
    'När känner du dig som mest sedd av mig?',
  );
  await button(page, 'Starta gemensam reflektion').click();
  const text = page.getByLabel('Kommunikation · egna ord');
  await text.fill('Utkast här');
  await expect(button(page, 'Spara och pausa')).toBeDisabled();
  await page.getByLabel('Jag vill spara för hela gruppen Hemma').check();
  await checkPage(page);
  await command(page, base, '/api/workspaces/' + workspaceId + '/exercises', {
    kind: 'relationship',
    definitionVersion: 1,
    step: 1,
    expectedVersion: 0,
    complete: false,
    questions: [],
    entries: [
      'communication',
      'closeness',
      'trust',
      'appreciation',
      'time',
      'teamwork',
      'relief',
      'experiences',
    ].map((title) => ({ title, meaning: 'Sparat i annan flik' })),
    reflection: '',
    nextAction: '',
  });
  await button(page, 'Spara och pausa').click();
  await expect(page.getByRole('alert')).toContainText('Utkastet har ändrats.');
  await expect(text).toHaveValue('Utkast här');
  await button(page, 'Läs in sparade svar').click();
  await button(page, 'Fortsätt med relationshjulet').click();
  await expect(text).toHaveValue('Sparat i annan flik');
});
