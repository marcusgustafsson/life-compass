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

test('writes a private mission, keeps revisions and reads the same direction in planning and reflection', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'mission@example.test');
  const root = system.url + '/workspaces/' + user.personalWorkspaceId;
  await page.goto(root + '/compass');
  const panel = page.getByRole('region', { name: 'Mitt livsuppdrag' });
  const start = panel.getByRole('button', { name: 'Skriv livsuppdrag' });
  await expect(start).toBeVisible();
  await start.press('Enter');
  const title = page.getByLabel('Rubrik', { exact: true });
  await expect(title).toBeFocused();
  await title.fill('Mer tid för varandra');
  await page
    .getByLabel('Mitt livsuppdrag', { exact: true })
    .filter({ visible: true })
    .and(page.locator('textarea'))
    .fill('Lyssna innan jag svarar.');
  const save = page.getByRole('button', {
    name: 'Spara livsuppdrag',
    exact: true,
  });
  await save.press('Enter');
  await expect(panel).toContainText('Lyssna innan jag svarar.');
  await panel
    .getByRole('button', { name: 'Redigera livsuppdrag' })
    .press('Enter');
  await title.fill('Närvaro i vardagen');
  await panel.locator('textarea[name=description]').fill('Ge plats åt samtal.');
  await save.click();
  await expect(panel).toContainText('Närvaro i vardagen');
  await panel.getByText('Versionshistorik', { exact: true }).press('Enter');
  const history = panel.getByRole('list');
  await expect(history.getByRole('listitem')).toHaveCount(2);
  await expect(history.getByRole('listitem').last()).toContainText(
    'Lyssna innan jag svarar.',
  );
  await expect(history.getByRole('listitem').first()).toContainText(
    'Ge plats åt samtal.',
  );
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
    path: info.outputPath('mission.png'),
    fullPage: true,
  });
  for (const url of [
    system.url + '/overview/' + user.personalWorkspaceId,
    root + '/goals',
    root + '/week',
    root + '/year/2026',
    root + '/wheel',
  ]) {
    await page.goto(url);
    const summary = page.getByRole('region', { name: 'Mitt livsuppdrag' });
    await expect(summary).toContainText('Närvaro i vardagen');
    await expect(summary).toContainText('Ge plats åt samtal.');
    await expect(summary).not.toContainText('Lyssna innan jag svarar.');
    await expect(summary.locator('textarea')).toHaveCount(0);
    await expect(summary.getByRole('link')).toHaveAttribute(
      'href',
      '/workspaces/' + user.personalWorkspaceId + '/compass',
    );
  }
});
test('separates personal and shared mission cards and keeps the group draft on conflict', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'mission@example.test');
  const g = await command(page, system.url, '/api/groups', {
    name: 'Hemmalaget',
  });
  const group = (
    await (await page.request.get(system.url + '/api/groups/' + g.id)).json()
  ).workspaceId;
  await command(
    page,
    system.url,
    '/api/workspaces/' + u.personalWorkspaceId + '/compass',
    { kind: 'mission', title: 'Privat riktning' },
  );
  await page.goto(system.url + '/workspaces/' + group + '/compass');
  const panel = page.getByRole('region', { name: 'Vårt livsuppdrag' });
  await expect(panel).toBeVisible();
  await expect(page.getByText('Privat riktning')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Skriv livsuppdrag' }).click();
  const title = panel.getByLabel('Rubrik', { exact: true });
  await title.fill('Vår gemensamma kompass');
  const save = panel.getByRole('button', { name: 'Spara livsuppdrag' });
  await save.click();
  await panel.getByRole('button', { name: 'Redigera livsuppdrag' }).click();
  await title.fill('Vårt utkast');
  const api = '/api/workspaces/' + group + '/compass';
  const record = (await (await page.request.get(system.url + api)).json())
    .items[0];
  await command(page, system.url, api + '/' + record.id, {
    ...record,
    title: 'Gruppens senaste',
    expectedVersion: record.version,
  });
  await save.click();
  await expect(panel.getByRole('alert')).toContainText('ändrats');
  await expect(title).toHaveValue('Vårt utkast');
  await panel.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(title).toHaveValue('Gruppens senaste');
  await panel.getByRole('button', { name: 'Avbryt' }).click();
  await expect(panel).toContainText('Gruppens senaste');
  await page.goto(system.url + '/overview');
  const mine = page.getByRole('region', { name: 'Mitt livsuppdrag' });
  const ours = page.getByRole('region', { name: 'Vårt livsuppdrag' });
  await expect(mine.getByRole('link')).toHaveAttribute(
    'href',
    '/workspaces/' + u.personalWorkspaceId + '/compass',
  );
  await expect(ours.getByRole('link')).toHaveAttribute(
    'href',
    '/workspaces/' + group + '/compass',
  );
  await expect(mine).toContainText('Privat riktning');
  await expect(ours).toContainText('Gruppens senaste');
  await expect(mine).not.toContainText('Gruppens senaste');
  await expect(ours).not.toContainText('Privat riktning');
  await page.goto(system.url + '/workspaces/' + group + '/goals');
  const direction = page.getByRole('region', { name: 'Vårt livsuppdrag' });
  await expect(direction).toContainText('Gruppens senaste');
  await expect(page.getByText('Privat riktning')).toHaveCount(0);
  await expect(direction.getByRole('link')).toHaveAttribute(
    'href',
    '/workspaces/' + group + '/compass',
  );
  await expect(direction.locator('textarea')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await direction.getByRole('link').press('Enter');
  await expect(page).toHaveURL(
    system.url + '/workspaces/' + group + '/compass',
  );
});

test('restores a mission without offering another active one and keeps long summaries compact', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'archive@example.test');
  const root = '/workspaces/' + u.personalWorkspaceId;
  const description =
    'Jag vill göra plats för återhämtning. '.repeat(15) +
    'Det här är min riktning.';
  await command(page, system.url, '/api' + root + '/compass', {
    kind: 'mission',
    title: 'Vila',
    description,
  });
  await page.goto(system.url + root + '/compass');
  const panel = page.getByRole('region', { name: 'Mitt livsuppdrag' });
  await panel.getByRole('button', { name: 'Arkivera' }).click();
  await expect(panel.getByText('Skriv livsuppdrag')).toBeVisible();
  await page.getByLabel('Visa arkiverade').check();
  await page
    .getByRole('article', { name: 'Vila' })
    .getByRole('button', { name: 'Återställ' })
    .click();
  await expect(panel.getByRole('heading', { name: 'Vila' })).toBeVisible();
  await panel.getByText('Versionshistorik').click();
  await expect(panel.getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button', { name: 'Ny kompassdel' }).click();
  await expect(page.locator('select[name=kind]')).toBeVisible();
  await expect(
    page.locator('select[name=kind] option[value=mission]'),
  ).toHaveCount(0);
  await page.goto(system.url + '/overview/' + u.personalWorkspaceId);
  await expect(panel.getByText('Vila', { exact: true })).toBeVisible();
  await expect(panel.getByText(description)).toBeHidden();
  await panel.getByText('Visa hela livsuppdraget').press('Enter');
  await expect(panel.getByText(description)).toBeVisible();
});

test('discards the visible group mission and draft when history detects revoked access', async ({
  page,
  system,
  browser,
}) => {
  const owner = await browser.newPage();
  try {
    const u = await login(page, system.url, 'member@example.test');
    await login(owner, system.url, 'owner@example.test');
    const g = await command(owner, system.url, '/api/groups', {
      name: 'Laget',
    });
    const url = '/api/groups/' + g.id;
    const invitation = await command(owner, system.url, url + '/invitations', {
      email: 'member@example.test',
    });
    await command(
      page,
      system.url,
      '/api/invitations/' +
        new URL(invitation.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const { workspaceId } = await (
      await page.request.get(system.url + url)
    ).json();
    const root = '/workspaces/' + workspaceId + '/compass';
    await command(owner, system.url, '/api' + root, {
      kind: 'mission',
      title: 'Bara för laget',
    });
    await page.goto(system.url + root);
    const panel = page.getByRole('region', { name: 'Vårt livsuppdrag' });
    await panel.getByRole('button', { name: 'Redigera livsuppdrag' }).click();
    await panel.getByLabel('Rubrik', { exact: true }).fill('Hemligt utkast');
    await command(owner, system.url, url + '/members/' + u.id, {}, 'DELETE');
    await panel.getByText('Versionshistorik').click();
    await expect(page.locator('input[name=title]')).toHaveCount(0);
    await expect(panel).toHaveCount(0);
  } finally {
    await owner.close();
  }
});

test('opens workspace compass titles on demand in overview, week and year', async ({
  page,
  system,
}) => {
  const base = system.url;
  const me = await login(page, base, 'alex@example.test');
  const g = await command(page, base, '/api/groups', { name: 'Hemma' });
  const { workspaceId } = await (
    await page.request.get(base + '/api/groups/' + g.id)
  ).json();
  const kinds = ['value', 'role', 'principle', 'vision'];
  const scopes = [
    [workspaceId, 'Familj', 'Vårt livsuppdrag'],
    [me.personalWorkspaceId, 'Personligt', 'Mitt livsuppdrag'],
  ] as const;
  for (const [id, prefix] of scopes) {
    for (const kind of ['mission', ...kinds])
      await command(page, base, '/api/workspaces/' + id + '/compass', {
        kind,
        title: prefix + ' ' + kind,
        description: 'Längre text ' + kind,
      });
  }
  for (const [id, prefix, label] of scopes) {
    for (const path of [
      '/overview',
      '/workspaces/' + id + '/week',
      '/workspaces/' + id + '/year/2026',
    ]) {
      await page.goto(base + path);
      const card = page.getByRole('region', { name: label });
      await expect(card).toContainText(prefix + ' mission');
      const toggle = card.getByText('Värderingar, roller och principer', {
        exact: true,
      });
      await expect(toggle).toBeVisible();
      await expect(card).not.toContainText(prefix + ' value');
      await toggle.press('Enter');
      for (const kind of kinds)
        await expect(card).toContainText(prefix + ' ' + kind);
      await expect(card).not.toContainText(
        prefix === 'Familj' ? 'Personligt' : 'Familj value',
      );
      await expect(card).not.toContainText('Längre text role');
      await expect(toggle).toBeFocused();
      const clearance = await toggle.evaluate((summary) => {
        const outline = getComputedStyle(summary);
        const bottom =
          summary.getBoundingClientRect().bottom +
          parseFloat(outline.outlineWidth) +
          parseFloat(outline.outlineOffset);
        return summary.nextElementSibling!.getBoundingClientRect().top - bottom;
      });
      expect(clearance).toBeGreaterThanOrEqual(0);
      await toggle.press('Enter');
      await expect(card).not.toContainText(prefix + ' value');
    }
  }
});

test('retries compass details without losing the visible mission', async ({
  page,
  system,
}) => {
  const base = system.url;
  const me = await login(page, base, 'alex@example.test');
  const path = '/api/workspaces/' + me.personalWorkspaceId + '/compass';
  await command(page, base, path, { kind: 'mission', title: 'Vara här' });
  await command(page, base, path, { kind: 'value', title: 'Vänlighet' });
  await page.goto(base + '/overview');
  const card = page.getByRole('region', { name: 'Mitt livsuppdrag' });
  await expect(card).toContainText('Vara här');
  await page.route('**' + path, (r) => r.abort(), { times: 1 });
  await card.getByText('Värderingar, roller och principer').press('Enter');
  await expect(card.getByRole('alert')).toContainText(
    'Livskompassen kunde inte hämtas.',
  );
  await expect(card).toContainText('Vara här');
  await card
    .getByRole('button', { name: 'Hämta Livskompassen igen' })
    .press('Enter');
  await expect(card).toContainText('Vänlighet');
});
