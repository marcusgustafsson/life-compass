import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
const route = (w: string) => '/workspaces/' + w + '/finance/scenarios';
const root = (w: string) => '/api' + route(w);
async function command(page: Page, base: string, path: string, body: object) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const r = await page.request.post(base + path, {
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data: body,
  });
  expect(r.ok(), await r.text()).toBe(true);
  return r.json();
}
async function login(page: Page, base: string) {
  await command(page, base, '/api/development/accounts', {
    email: 'saved@example.test',
    displayName: 'Scenario',
  });
  await command(page, base, '/api/onboarding', {});
  const u = (await (await page.request.get(base + '/api/session')).json()).user;
  await page.goto(base + route(u.personalWorkspaceId));
  await expect(
    page.getByRole('heading', { name: 'Kapitalscenarier', exact: true }),
  ).toBeVisible();
  return u.personalWorkspaceId as string;
}
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const library = (page: Page) =>
  page.getByRole('region', { name: 'Sparade jämförelser', exact: true });
const archive = (page: Page) =>
  page.getByRole('region', { name: 'Arkiverade jämförelser', exact: true });
const row = (page: Page, title: string) =>
  library(page)
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
async function draft(page: Page, title = 'Mitt scenario') {
  await button(page, 'Fyll i fiktivt exempel').click();
  await button(page, 'Beräkna scenarier').click();
  await button(page, 'Spara jämförelse').click();
  await expect(page.getByLabel('Namn', { exact: true })).toBeFocused();
  await page.getByLabel('Namn', { exact: true }).fill(title);
}
const input = (title = 'API-scenario') => ({
  id: crypto.randomUUID(),
  title,
  note: '',
  modelVersion: 1,
  assumptions: {
    start: '100.00',
    monthly: '0.00',
    currency: 'SEK',
    years: 1,
    rateA: 1200,
    rateB: -1200,
    inflation: 0,
  },
});
const edit = (r: Record<string, unknown>, changes: object = {}) => ({
  id: r.id,
  title: r.title,
  note: r.note,
  modelVersion: r.modelVersion,
  assumptions: r.assumptions,
  archived: r.archived,
  expectedVersion: r.version,
  ...changes,
});
async function list(page: Page, base: string, w: string) {
  return (await (await page.request.get(base + root(w))).json()).items;
}
test('saves, opens, updates, copies, archives and restores with accessible responsive data', async ({
  page,
  system,
}, info) => {
  const w = await login(page, system.url),
    title = 'Framtid ' + 'x'.repeat(72);
  await draft(page, title);
  await expect(page.getByLabel('Startkapital', { exact: true })).toBeDisabled();
  await page
    .getByLabel('Anteckning', { exact: true })
    .fill('Fiktivt långsiktigt exempel');
  await button(page, 'Spara scenario').focus();
  await page.keyboard.press('Enter');
  await expect(row(page, title)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Startkapital', { exact: true })).toHaveValue(
    '0',
  );
  await row(page, title)
    .getByRole('button', { name: 'Öppna', exact: true })
    .click();
  await expect(page.getByLabel('Startkapital', { exact: true })).toHaveValue(
    '100000.00',
  );
  await expect(
    page.getByRole('region', { name: 'Jämförelse', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Månadssparande', { exact: true }).fill('2000');
  await button(page, 'Beräkna scenarier').click();
  await button(page, 'Uppdatera jämförelse').click();
  await button(page, 'Spara scenario').click();
  await expect
    .poll(async () => (await list(page, system.url, w))[0].assumptions.monthly)
    .toBe('2000.00');
  const original = (await list(page, system.url, w))[0];
  await button(page, 'Spara som kopia').click();
  await expect(page.getByLabel('Anteckning', { exact: true })).toHaveValue(
    'Fiktivt långsiktigt exempel',
  );
  await page.getByLabel('Namn', { exact: true }).fill('Alternativ');
  await page
    .getByLabel('Anteckning', { exact: true })
    .fill('Kopians egen anteckning');
  await button(page, 'Spara scenario').click();
  await expect(row(page, 'Alternativ')).toBeVisible();
  const saved = await list(page, system.url, w);
  expect(saved.find((r: { id: string }) => r.id === original.id)).toEqual(
    original,
  );
  const copy = saved.find((r: { title: string }) => r.title === 'Alternativ');
  expect(copy.id).not.toBe(original.id);
  expect(copy.note).toBe('Kopians egen anteckning');
  await page.reload();
  await row(page, 'Alternativ')
    .getByRole('button', { name: 'Öppna', exact: true })
    .click();
  await button(page, 'Uppdatera jämförelse').click();
  await expect(page.getByLabel('Anteckning', { exact: true })).toHaveValue(
    'Kopians egen anteckning',
  );
  await button(page, 'Avbryt sparande').click();
  await row(page, 'Alternativ')
    .getByRole('button', { name: 'Arkivera', exact: true })
    .click();
  await expect(row(page, 'Alternativ')).toHaveCount(0);
  await button(page, 'Visa arkiv').click();
  await archive(page)
    .getByRole('button', { name: 'Återställ', exact: true })
    .click();
  await expect(row(page, 'Alternativ')).toBeVisible();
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
      path: info.outputPath('saved-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});
test('preserves conflict drafts until explicit reload and never overwrites newer server assumptions', async ({
  page,
  system,
}) => {
  const w = await login(page, system.url);
  const first = await command(page, system.url, root(w), input());
  await page.reload();
  await row(page, 'API-scenario')
    .getByRole('button', { name: 'Öppna', exact: true })
    .click();
  await button(page, 'Uppdatera jämförelse').click();
  await page.getByLabel('Namn', { exact: true }).fill('Mitt osparade namn');
  await command(
    page,
    system.url,
    root(w) + '/' + first.id + '/edit',
    edit(first, {
      title: 'Nytt på servern',
      assumptions: { ...first.assumptions, start: '999.00' },
    }),
  );
  await button(page, 'Spara scenario').click();
  await expect(page.getByRole('alert')).toContainText('ändrats');
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Mitt osparade namn',
  );
  await button(page, 'Hämta senaste version').click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Startkapital', { exact: true })).toHaveValue(
    '999.00',
  );
  await expect(button(page, 'Uppdatera jämförelse')).toBeEnabled();
});
test('retries an uncertain create with its original id and displays the current archived record', async ({
  page,
  system,
}) => {
  const w = await login(page, system.url);
  let first = true;
  let original: object | undefined;
  await page.route('**' + root(w), async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    if (first) {
      first = false;
      original = r.request().postDataJSON();
      const response = await r.fetch(),
        saved = await response.json();
      await command(
        page,
        system.url,
        root(w) + '/' + saved.id + '/edit',
        edit(saved, {
          title: 'Ändrad under återförsök',
          archived: true,
          assumptions: { ...saved.assumptions, start: '123.00' },
        }),
      );
      await r.abort('failed');
    } else {
      expect(r.request().postDataJSON()).toEqual(original);
      await r.continue();
    }
  });
  await draft(page);
  await button(page, 'Spara scenario').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Namn', { exact: true })).toBeDisabled();
  await button(page, 'Spara scenario').click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Startkapital', { exact: true })).toHaveValue(
    '123.00',
  );
  await expect(button(page, 'Uppdatera jämförelse')).toBeDisabled();
  await expect(button(page, 'Spara som kopia')).toBeEnabled();
  expect(await list(page, system.url, w)).toEqual([]);
});
test('confirms successful save independently of a failed list refresh and recovers without duplicate writes', async ({
  page,
  system,
}) => {
  const w = await login(page, system.url);
  await draft(page);
  let writes = 0,
    fail = false;
  await page.route('**' + root(w), async (r) => {
    if (r.request().method() === 'POST') {
      writes++;
      const response = await r.fetch();
      fail = true;
      return r.fulfill({ response });
    }
    if (fail) return r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
    return r.continue();
  });
  await button(page, 'Spara scenario').click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Sparad. Jämförelsen finns i arbetsytan.' }),
  ).toHaveText('Sparad. Jämförelsen finns i arbetsytan.');
  await expect(page.getByRole('alert')).toBeVisible();
  fail = false;
  await button(page, 'Försök igen').click();
  await expect(row(page, 'Mitt scenario')).toBeVisible();
  expect(writes).toBe(1);
});
test('cancelled late save cannot replace a newer calculation', async ({
  page,
  system,
}) => {
  const w = await login(page, system.url);
  let release: () => void = () => {};
  let reached: () => void = () => {};
  const arrived = new Promise<void>((r) => (reached = r)),
    gate = new Promise<void>((r) => (release = r));
  await page.route('**' + root(w), async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    const response = await r.fetch();
    reached();
    await gate;
    await r.fulfill({ response }).catch(() => {});
  });
  await draft(page);
  await button(page, 'Spara scenario').click();
  await arrived;
  await button(page, 'Avbryt sparande').click();
  await page.getByLabel('Startkapital', { exact: true }).fill('321');
  await button(page, 'Beräkna scenarier').click();
  release();
  await button(page, 'Uppdatera lista').click();
  await expect(row(page, 'Mitt scenario')).toBeVisible();
  await expect(page.getByLabel('Startkapital', { exact: true })).toHaveValue(
    '321',
  );
  await expect(button(page, 'Spara jämförelse')).toBeEnabled();
});
test('preserves drafts through transient read failure and clears them after denied access', async ({
  page,
  system,
}) => {
  const w = await login(page, system.url);
  await draft(page);
  let status = 503;
  await page.route('**' + root(w), (r) =>
    r.request().method() === 'GET'
      ? r.fulfill({
          status,
          json: { code: status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE' },
        })
      : r.continue(),
  );
  await button(page, 'Uppdatera lista').click();
  await expect(page.getByLabel('Namn', { exact: true })).toBeHidden();
  await page.unroute('**' + root(w));
  await button(page, 'Försök igen').click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Mitt scenario',
  );
  status = 404;
  await page.route('**' + root(w), (r) =>
    r.fulfill({ status, json: { code: 'NOT_FOUND' } }),
  );
  await button(page, 'Uppdatera lista').click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveCount(0);
  await page.unroute('**' + root(w));
  await page.reload();
  await expect(page.getByLabel('Startkapital', { exact: true })).toHaveValue(
    '0',
  );
});
test('handles capacity, long names, archived paging and focus after the last active slot', async ({
  page,
  system,
}) => {
  const w = await login(page, system.url);
  await system.seedScenarioCapacity(w);
  await page.reload();
  await draft(page, 'Sista platsen');
  await button(page, 'Spara scenario').click();
  await expect(row(page, 'Sista platsen')).toBeVisible();
  await expect(button(page, 'Spara som kopia')).toBeDisabled();
  await expect(button(page, 'Uppdatera jämförelse')).toBeEnabled();
  await button(page, 'Visa arkiv').click();
  await expect(archive(page).getByRole('article')).toHaveCount(50);
  await expect(
    archive(page)
      .getByRole('button', { name: 'Återställ', exact: true })
      .first(),
  ).toBeDisabled();
  await row(page, 'Sista platsen')
    .getByRole('button', { name: 'Arkivera', exact: true })
    .click();
  await expect(button(page, 'Uppdatera lista')).toBeFocused();
  await archive(page)
    .getByRole('button', { name: 'Återställ', exact: true })
    .last()
    .click();
  await expect(button(page, 'Uppdatera lista')).toBeFocused();
  await button(page, 'Äldre jämförelser').click();
  await expect(archive(page).getByRole('article')).toHaveCount(5);
  await button(page, 'Nyare jämförelser').click();
  await expect(archive(page).getByRole('article')).toHaveCount(50);
});
test('a pending save cannot leak into a different workspace', async ({
  page,
  system,
}) => {
  const w = await login(page, system.url);
  const group = await command(page, system.url, '/api/groups', {
    name: 'Scenariogrupp',
  });
  const detail = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  const groupWorkspace = detail.workspaceId;
  let release: () => void = () => {},
    reached: () => void = () => {};
  const arrived = new Promise<void>((r) => (reached = r)),
    gate = new Promise<void>((r) => (release = r));
  await page.route('**' + root(w), async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    const response = await r.fetch();
    reached();
    await gate;
    await r.fulfill({ response }).catch(() => {});
  });
  await draft(page, 'Privat utkast');
  await button(page, 'Spara scenario').click();
  await arrived;
  await page.evaluate(() => {
    document.documentElement.dataset.scenarioDocument = 'original';
  });
  await page.getByRole('link', { name: 'Byt arbetsyta', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption(groupWorkspace);
  await page
    .locator('article a[href="/workspaces/' + groupWorkspace + '/finance"]')
    .click();
  await page
    .getByRole('link', { name: 'Kapitalscenarier', exact: true })
    .click();
  await draft(page, 'Gruppens osparade utkast');
  release();
  await button(page, 'Uppdatera lista').click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-scenario-document',
    'original',
  );
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Gruppens osparade utkast',
  );
  await expect(
    page.getByText('Sparad. Jämförelsen finns i arbetsytan.', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel('Startkapital', { exact: true })).toHaveValue(
    '100000',
  );
  await expect(library(page)).not.toContainText('Privat utkast');
  expect(await list(page, system.url, groupWorkspace)).toEqual([]);
});

for (const mode of ['cancel', 'denied'] as const)
  test(
    'late conflict reload stays scoped after ' + mode,
    async ({ page, system }) => {
      const w = await login(page, system.url),
        first = await command(
          page,
          system.url,
          root(w),
          input('Första jämförelsen'),
        );
      await command(page, system.url, root(w), input('Andra jämförelsen'));
      await page.reload();
      await row(page, 'Första jämförelsen')
        .getByRole('button', { name: 'Öppna', exact: true })
        .click();
      await button(page, 'Uppdatera jämförelse').click();
      await command(
        page,
        system.url,
        root(w) + '/' + first.id + '/edit',
        edit(first, {
          title: 'Sent privat svar',
          assumptions: { ...first.assumptions, start: '987654.00' },
        }),
      );
      await button(page, 'Spara scenario').click();
      await expect(page.getByRole('alert')).toContainText('ändrats');
      let release: () => void = () => {},
        reached: () => void = () => {},
        finished: () => void = () => {};
      const arrived = new Promise<void>((r) => (reached = r)),
        gate = new Promise<void>((r) => (release = r)),
        delivered = new Promise<void>((r) => (finished = r));
      await page.route('**' + root(w) + '/' + first.id, async (r) => {
        const response = await r.fetch();
        reached();
        await gate;
        await r.fulfill({ response }).catch(() => {});
        finished();
      });
      await button(page, 'Hämta senaste version').click();
      await arrived;
      if (mode === 'cancel') {
        await button(page, 'Avbryt sparande').click();
        await row(page, 'Andra jämförelsen')
          .getByRole('button', { name: 'Öppna', exact: true })
          .click();
        await button(page, 'Uppdatera jämförelse').click();
        await page
          .getByLabel('Namn', { exact: true })
          .fill('Nyare osparat namn');
      } else {
        await page.route('**' + root(w), (r) =>
          r.fulfill({ status: 404, json: { code: 'NOT_FOUND' } }),
        );
        await button(page, 'Uppdatera lista').click();
        await expect(page.getByLabel('Namn', { exact: true })).toHaveCount(0);
      }
      release();
      await delivered;
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      if (mode === 'cancel') {
        await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
          'Nyare osparat namn',
        );
        await expect(
          page.getByLabel('Startkapital', { exact: true }),
        ).toHaveValue('100.00');
      } else {
        await expect(
          page.getByRole('region', { name: 'Jämförelse', exact: true }),
        ).toHaveCount(0);
        await expect(
          page.getByLabel('Startkapital', { exact: true }),
        ).toHaveCount(0);
      }
      await expect(
        page.getByText('Sent privat svar', { exact: true }),
      ).toHaveCount(0);
    },
  );
