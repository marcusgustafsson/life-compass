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

test('uses explicit one-to-one pairs in group-only views, handles missing fields, history, revocation and lost membership', async ({
  page,
  browser,
  system,
}, info) => {
  const partner = await browser.newPage();
  try {
    const base = system.url;
    const me = await login(page, base, 'alex@example.test'),
      other = await login(partner, base, 'bea@example.test');
    const g = await command(partner, base, '/api/groups', { name: 'Hemma' });
    const invite = await command(
      partner,
      base,
      '/api/groups/' + g.id + '/invitations',
      { email: 'alex@example.test' },
    );
    await command(
      page,
      base,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const { workspaceId } = await (
      await page.request.get(base + '/api/groups/' + g.id)
    ).json();
    async function prepare(p: Page, person: typeof me, titles: string[]) {
      const root = '/api/workspaces/' + person.personalWorkspaceId;
      const areas = await Promise.all(
        titles.map((title) =>
          command(p, base, root + '/compass', { title, kind: 'area' }),
        ),
      );
      return async (title: string, date: string, n: number, publish = true) => {
        const a = await command(p, base, root + '/assessments', {
          title: 'Bara privat',
          assessedOn: date,
          entries: areas.map((x, i) => ({
            areaId: x.id,
            satisfaction: n + i,
            importance: i === 1 ? 4 : 9,
            target: 9,
            working: 'Promenader',
            nextAction: 'Hemligt steg',
            reflection: 'Hemlig anteckning',
          })),
        });
        if (publish)
          return command(p, base, root + '/assessments/' + a.id + '/share', {
            title,
            expectedAuthorName: person.displayName,
            destinationWorkspaceId: workspaceId,
            areaIds: areas.map((x) => x.id),
            fields: ['satisfaction', 'importance', 'target'],
          });
      };
    }
    const mine = await prepare(page, me, ['Familj', 'Hälsa', 'Vila']);
    const theirs = await prepare(partner, other, [
      'Familj',
      'Motion',
      'Vänner',
      'Sömn',
    ]);
    await mine('Jag', '2026-10-12', 4, false);
    const older = await theirs('Tidigare', '2026-10-01', 3);
    await theirs('Nu i december', '2026-12-01', 5);
    const latest = await theirs('Nu i december', '2026-12-01', 6);
    await page.goto(base + '/workspaces/' + me.personalWorkspaceId + '/wheel');
    await page.getByRole('button', { name: 'Dela valda delar' }).click();
    const form = page.getByRole('region', { name: 'Välj vad du vill dela' });
    await form.getByLabel('Grupp', { exact: true }).selectOption(workspaceId);
    await form
      .getByLabel('Vem får läsa?')
      .selectOption({ label: 'Hela gruppen' });
    for (const name of ['Familj', 'Hälsa', 'Vila']) {
      await form.getByLabel(name, { exact: true }).check();
      const row = form.getByRole('group', {
        name: 'Fält att ta med · ' + name,
        exact: true,
      });
      await row.getByLabel('Nöjdhet (1–10)').check();
      if (name !== 'Vila') await row.getByLabel('Önskat läge (1–10)').check();
      if (name === 'Familj') {
        await row.getByLabel('Betydelse (1–10)').check();
        await row.getByLabel('Vad fungerar bra?').check();
      }
    }
    await form.getByRole('button', { name: 'Förhandsvisa delning' }).click();
    const preview = page.getByRole('region', {
      name: 'Förhandsvisning av delningen',
    });
    await expect(preview).not.toContainText('Hemlig');
    await expect(preview.getByText('Promenader', { exact: false })).toHaveCount(
      1,
    );
    await preview.getByRole('button', { name: 'Bekräfta och dela' }).click();
    await expect(page.getByText('Delningen är sparad.')).toBeVisible();
    const privateRequests: string[] = [];
    page.on('request', (req) => {
      if (
        req
          .url()
          .includes(
            '/api/workspaces/' + me.personalWorkspaceId + '/assessments',
          )
      )
        privateRequests.push(req.url());
    });
    const nav = page.getByRole('navigation', { name: 'Välj livshjul' });
    await nav.getByRole('link', { name: 'Partnerns delade livshjul' }).click();
    await expect(page).toHaveURL(new RegExp(workspaceId + '/wheel'));
    await expect(
      page.getByRole('heading', { name: 'Partnerns delade livshjul' }),
    ).toBeVisible();
    await expect(page.locator('main')).not.toContainText('Hemlig');
    const choices = await page
      .getByLabel('Partnerns delning', { exact: true })
      .getByRole('option', { name: /Nu i december/ })
      .allTextContents();
    expect(new Set(choices).size).toBe(2);
    await page
      .getByLabel('Partnerns delning', { exact: true })
      .selectOption(latest.id);
    await page
      .getByLabel('Tidigare delning', { exact: true })
      .selectOption(older.id);
    const map = async (left: string, right: string) =>
      page
        .getByLabel('Koppla ' + left, { exact: true })
        .selectOption({ label: right });
    await map('Familj', 'Familj');
    await expect(page.getByRole('table')).toContainText('3');
    await nav.getByRole('link', { name: 'Jämför våra livshjul' }).click();
    await page
      .getByLabel('Partnerns delning', { exact: true })
      .selectOption(latest.id);
    await expect(page.getByLabel('Koppla Familj', { exact: true })).toHaveValue(
      '',
    );
    await expect(page.getByRole('table')).toHaveCount(0);
    await map('Familj', 'Familj');
    await expect(
      page
        .getByLabel('Koppla Hälsa', { exact: true })
        .getByRole('option', { name: 'Familj' }),
    ).toBeDisabled();
    const health = page.getByLabel('Koppla Hälsa', { exact: true });
    await health.focus();
    await health.press('m');
    await expect(health.locator('option:checked')).toHaveText('Motion');
    await map('Vila', 'Sömn');
    const table = page.getByRole('table');
    await expect(table).toContainText('Sömn');
    await expect(
      page.getByText('Utan koppling', { exact: false }),
    ).toContainText('Vänner');
    await expect(
      page.getByRole('region', { name: 'Att prata om' }),
    ).toContainText('Familj');
    await expect(
      page.getByRole('region', { name: 'Att prata om' }),
    ).toContainText('Viktigt för båda');
    const radar = page.getByRole('img', {
      name: 'Livshjul – nöjdhet per område',
    });
    await expect(radar.locator('circle')).toHaveCount(6);
    await page.getByLabel('Jämför värde').selectOption('target');
    await expect(page.getByRole('img').locator('circle')).toHaveCount(5);
    await expect(
      table.getByRole('row').filter({ hasText: 'Vila' }),
    ).toContainText('—');
    await page.getByLabel('Jämför värde').selectOption('satisfaction');
    await radar.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: info.outputPath('comparison.png') });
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
    expect(privateRequests).toEqual([]);
    const button = page.getByRole('button', { name: 'Uppdatera delningar' });
    await button.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    const offset = await page.evaluate(() => scrollY);
    await page.route(
      '**/api/workspaces/*/shared',
      async (route) => {
        const response = await route.fetch();
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    const refreshed = page.waitForResponse((r) => r.url().endsWith('/shared'));
    await button.click();
    await refreshed;
    await expect(table).toBeVisible();
    expect(
      Math.abs((await page.evaluate(() => scrollY)) - offset),
    ).toBeLessThan(5);
    await page
      .getByLabel('Partnerns delning', { exact: true })
      .selectOption(older.id);
    await expect(table).toHaveCount(0);
    await map('Familj', 'Familj');
    await command(
      partner,
      base,
      '/api/published-assessments/' + older.id + '/revoke',
      {},
    );
    await page.getByRole('button', { name: 'Uppdatera delningar' }).click();
    await expect(page.locator('option[value="' + older.id + '"]')).toHaveCount(
      0,
    );
    await expect(table).toHaveCount(0);
    await nav.getByRole('link', { name: 'Vårt gemensamma livshjul' }).click();
    await expect(
      page.getByText('Du har inte sparat någon reflektion än.'),
    ).toBeVisible();
    await nav.getByRole('link', { name: 'Partnerns delade livshjul' }).click();
    await expect(
      page.getByLabel('Partnerns delning', { exact: true }),
    ).toBeVisible();
    await command(
      partner,
      base,
      '/api/groups/' + g.id + '/members/' + me.id,
      {},
      'DELETE',
    );
    await page.getByRole('button', { name: 'Uppdatera delningar' }).click();
    await expect(
      page.getByLabel('Partnerns delning', { exact: true }),
    ).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('Nu i december');
  } finally {
    await partner.close();
  }
});

test('shares with a named recipient and compares only reciprocal copies', async ({
  page,
  browser,
  system,
}, info) => {
  const partner = await browser.newPage();
  const third = await browser.newPage();
  try {
    const base = system.url;
    const me = await login(page, base, 'alex@example.test'),
      other = await login(partner, base, 'bea@example.test');
    const g = await command(partner, base, '/api/groups', { name: 'Hemma' });
    const visitor = await login(third, base, 'charlie@example.test');
    const invitation = await command(
      partner,
      base,
      '/api/groups/' + g.id + '/invitations',
      { email: 'charlie@example.test' },
    );
    await command(
      third,
      base,
      '/api/invitations/' +
        new URL(invitation.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const invite = await command(
      partner,
      base,
      '/api/groups/' + g.id + '/invitations',
      { email: 'alex@example.test' },
    );
    await command(
      page,
      base,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const { workspaceId } = await (
      await page.request.get(base + '/api/groups/' + g.id)
    ).json();
    async function prepare(p: Page, user: typeof me) {
      const root = '/api/workspaces/' + user.personalWorkspaceId;
      const area = await command(p, base, root + '/compass', {
        kind: 'area',
        title: 'Vila',
      });
      const saved = await command(p, base, root + '/assessments', {
        title: 'Bara privat',
        assessedOn: '2026-10-10',
        entries: [
          {
            areaId: area.id,
            satisfaction: 6,
            importance: 9,
            reflection: 'Hemlig anteckning',
          },
        ],
      });
      return {
        url: root + '/assessments/' + saved.id + '/share-direct',
        selections: [{ areaId: area.id, fields: ['satisfaction'] }],
      };
    }
    const theirs = await prepare(partner, other);
    await command(partner, base, theirs.url, {
      title: 'Beas vila',
      expectedAuthorName: 'bea',
      destinationWorkspaceId: workspaceId,
      recipientId: me.id,
      expectedRecipientName: 'alex',
      selections: theirs.selections,
    });
    const outside = await prepare(third, visitor);
    const single = await command(third, base, outside.url, {
      title: 'Charlies vila',
      expectedAuthorName: 'charlie',
      destinationWorkspaceId: workspaceId,
      recipientId: me.id,
      expectedRecipientName: 'alex',
      selections: outside.selections,
    });
    await prepare(page, me);
    const root = base + '/workspaces/' + me.personalWorkspaceId;
    await page.goto(root + '/wheel');
    await page.getByRole('button', { name: 'Dela valda delar' }).click();
    const form = page.getByRole('region', { name: 'Välj vad du vill dela' });
    await form.getByLabel('Grupp', { exact: true }).selectOption(workspaceId);
    const audience = form.getByLabel('Vem får läsa?');
    await expect(audience).toHaveValue('');
    await audience.selectOption({ label: 'Bara bea' });
    await form.getByLabel('Vila', { exact: true }).check();
    await form.getByLabel('Nöjdhet (1–10)').check();
    await form.getByRole('button', { name: 'Förhandsvisa delning' }).click();
    const preview = page.getByRole('region', {
      name: 'Förhandsvisning av delningen',
    });
    await expect(preview).toContainText('Bara bea');
    await expect(preview).not.toContainText('Till Hemma');
    await expect(preview).toContainText('I gruppen Hemma');
    await expect(preview).not.toContainText(
      /Hemlig|Bara privat|Alla i gruppen|Betydelse/,
    );
    await preview.getByRole('button', { name: 'Bekräfta och dela' }).click();
    await expect(page.getByText('Delningen är sparad.')).toBeVisible();
    await page.goto(
      base + '/workspaces/' + workspaceId + '/wheel?view=compare',
    );
    await expect(
      page.getByText('Ingen annan har delat ett livshjul med gruppen än.'),
    ).toBeVisible();
    await page
      .getByLabel('Vilka delningar vill du se?')
      .selectOption({ label: 'Mellan två personer' });
    const selected = page.getByLabel('Partnerns delning', { exact: true });
    await expect(selected.locator('option:checked')).toContainText('Beas vila');
    const bea = await selected.inputValue();
    await selected.selectOption(single.id);
    await expect(page.getByLabel('Min delning', { exact: true })).toHaveCount(
      0,
    );
    await expect(
      page.getByText(/Du har ingen delning till den här personen/),
    ).toBeVisible();
    await selected.selectOption(bea);
    await expect(page.getByRole('table')).toHaveCount(0);
    await page
      .getByLabel('Koppla Vila', { exact: true })
      .selectOption({ label: 'Vila' });
    await expect(page.getByRole('table')).toContainText('6');
    await expect(page.locator('main')).not.toContainText(/Hemlig|Bara privat/);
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
      path: info.outputPath('direct.png'),
      fullPage: true,
    });
    await command(
      third,
      base,
      '/api/direct-wheels/' + single.id + '/revoke',
      {},
    );
    await partner.goto(
      base + '/workspaces/' + other.personalWorkspaceId + '/shared',
    );
    const copy = partner.getByRole('article', { name: 'Beas vila' });
    await expect(copy).toContainText('Bara alex');
    await copy.getByRole('button', { name: 'Återkalla delning' }).click();
    await expect(copy).toHaveCount(0);
    await page.getByRole('button', { name: 'Uppdatera delningar' }).click();
    await expect(
      page.getByText('Ingen har delat ett livshjul direkt med dig här än.'),
    ).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
  } finally {
    await partner.close();
    await third.close();
  }
});
