import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
const route = (w: string) => '/workspaces/' + w + '/finance';
const root = (w: string) => '/api' + route(w);
async function command(
  page: Page,
  base: string,
  path: string,
  body: object,
  method = 'POST',
) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const response = await page.request.fetch(base + path, {
    method,
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data: body,
  });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}
async function login(page: Page, base: string, email: string) {
  await command(page, base, '/api/development/accounts', {
    email,
    displayName: email.split('@')[0],
  });
  await command(page, base, '/api/onboarding', {});
  const user = (await (await page.request.get(base + '/api/session')).json())
    .user;
  await command(
    page,
    base,
    '/api/workspaces/' + user.personalWorkspaceId + '/planning-settings',
    { timeZone: 'UTC' },
  );
  return user;
}

async function open(page: Page, base: string, w: string) {
  await page.goto(base + route(w));
  await expect(
    page.getByRole('heading', { name: 'Ekonomi', exact: true }),
  ).toBeVisible();
}
async function draft(
  page: Page,
  title: string,
  amount = '0,10',
  kind = 'asset',
  currency = 'SEK',
) {
  await page.getByRole('button', { name: 'Ny post', exact: true }).click();
  await expect(page.getByLabel('Namn', { exact: true })).toBeFocused();
  await page.getByLabel('Namn', { exact: true }).fill(title);
  await page.getByLabel('Belopp', { exact: true }).fill(amount);
  await page.getByLabel('Typ', { exact: true }).selectOption(kind);
  await page.getByLabel('Valuta', { exact: true }).selectOption(currency);
}
async function save(page: Page) {
  await page.getByRole('button', { name: 'Spara post', exact: true }).click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveCount(0);
}
const active = (page: Page) =>
  page.getByRole('region', { name: 'Tillgångar och skulder', exact: true });
const history = (page: Page) =>
  page.getByRole('region', { name: 'Sparad historik', exact: true });
const totals = (page: Page, currency: string) =>
  page.getByRole('region', { name: 'Saldo ' + currency, exact: true });
async function review(page: Page, note = 'Min bild av läget', date?: string) {
  await page
    .getByRole('button', { name: 'Spara historik', exact: true })
    .click();
  await page
    .getByLabel('Anteckning till historiken', { exact: true })
    .fill(note);
  if (date) await page.getByLabel('Avser datum', { exact: true }).fill(date);
  await page
    .getByRole('button', { name: 'Förhandsgranska historik', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Förhandsgranskning', exact: true }),
  ).toBeVisible();
}
async function capture(page: Page) {
  await page
    .getByRole('button', { name: 'Spara denna historik', exact: true })
    .click();
  await expect(
    page.getByLabel('Anteckning till historiken', { exact: true }),
  ).toHaveCount(0);
}
const input = (title = 'API-post', amount = '1.00') => ({
  id: crypto.randomUUID(),
  title,
  amount,
  kind: 'asset',
  currency: 'SEK',
  note: '',
});
const editInput = (r: Record<string, unknown>, changes: object = {}) => ({
  id: r.id,
  title: r.title,
  kind: r.kind,
  currency: r.currency,
  note: r.note,
  amount: r.amount,
  archived: r.archived,
  expectedVersion: r.version,
  ...changes,
});
async function apiSnapshot(page: Page, base: string, w: string) {
  const context = await (
      await page.request.get(base + root(w) + '/context')
    ).json(),
    values = { asOf: context.asOf, note: 'Fiktiv historik' };
  const p = await command(page, base, root(w) + '/snapshot-preview', values);
  return command(page, base, root(w) + '/snapshots', {
    ...values,
    requestId: crypto.randomUUID(),
    expectedContext: p.expectedContext,
  });
}
test('creates exact separate balances, archives and restores, and preserves captured history with accessible themes', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'finance-flow@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await draft(page, 'Första posten', '0,10');
  await save(page);
  await draft(page, 'Andra posten', '0,20');
  await save(page);
  await draft(page, 'Liten skuld', '0,15', 'liability');
  await save(page);
  await draft(page, 'Dollarpost', '9999999999999,99', 'asset', 'USD');
  await save(page);
  await expect(totals(page, 'SEK')).toContainText('0,30');
  await expect(totals(page, 'SEK')).toContainText('0,15');
  await expect(totals(page, 'USD')).toContainText('9999999999999,99');
  await active(page)
    .getByRole('article', { name: 'Första posten', exact: true })
    .getByRole('button', { name: 'Arkivera', exact: true })
    .click();
  await expect(
    active(page).getByRole('article', { name: 'Första posten', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Visa arkiverade', exact: true })
    .click();
  await page
    .getByRole('region', { name: 'Arkiverade poster', exact: true })
    .getByRole('article', { name: 'Första posten', exact: true })
    .getByRole('button', { name: 'Återställ', exact: true })
    .click();
  await expect(
    active(page).getByRole('article', { name: 'Första posten', exact: true }),
  ).toBeVisible();
  await review(page, 'Bevarad manuell bild', '1900-01-01');
  await capture(page);
  const entry = history(page).getByRole('article').first();
  await expect(entry).toContainText('1900-01-01');
  await expect(entry).toContainText('Sparad');
  await active(page)
    .getByRole('article', { name: 'Första posten', exact: true })
    .getByRole('button', { name: 'Redigera', exact: true })
    .click();
  await expect(page.getByLabel('Valuta', { exact: true })).toBeDisabled();
  await page.getByLabel('Belopp', { exact: true }).fill('100');
  await save(page);
  await entry.getByText('Visa detaljer', { exact: true }).click();
  await expect(entry).toContainText('Bevarad manuell bild');
  await expect(entry).toContainText('0,30');
  await expect(totals(page, 'SEK')).toContainText('100,20');
  await page.getByRole('button', { name: 'Ny post', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Namn', { exact: true })).toBeFocused();
  await page
    .getByRole('button', { name: 'Stäng formuläret', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Ny post', exact: true }),
  ).toBeFocused();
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
      path: info.outputPath('finance-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});
test('retains a conflicting account draft until explicit reload', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'finance-conflict@example.test'),
    w = user.personalWorkspaceId;
  const row = await command(page, system.url, root(w) + '/accounts', input());
  await open(page, system.url, w);
  await active(page)
    .getByRole('button', { name: 'Redigera', exact: true })
    .click();
  await page.getByLabel('Namn', { exact: true }).fill('Mitt utkast');
  await command(
    page,
    system.url,
    root(w) + '/accounts/' + row.id + '/edit',
    editInput(row, { title: 'Ändrad i annan flik' }),
  );
  await page.getByRole('button', { name: 'Spara post', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('har ändrats');
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Mitt utkast',
  );
  await page
    .getByRole('button', { name: 'Läs in senaste versionen', exact: true })
    .click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Ändrad i annan flik',
  );
});
test('requires a new snapshot preview after source changes without losing the note', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'finance-preview@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await review(page, 'Min anteckning är kvar');
  await command(
    page,
    system.url,
    root(w) + '/accounts',
    input('Ny från annan flik'),
  );
  await page
    .getByRole('button', { name: 'Spara denna historik', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('har ändrats');
  await expect(
    page.getByLabel('Anteckning till historiken', { exact: true }),
  ).toHaveValue('Min anteckning är kvar');
  await page
    .getByRole('button', { name: 'Förhandsgranska historik', exact: true })
    .click();
  await capture(page);
  await history(page).getByText('Visa detaljer', { exact: true }).click();
  await expect(history(page)).toContainText('Ny från annan flik');
});
test('retries a lost capture response after later edits without duplicating or rewriting history', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'finance-replay@example.test'),
    w = user.personalWorkspaceId;
  const row = await command(
    page,
    system.url,
    root(w) + '/accounts',
    input('Ursprunglig', '0.10'),
  );
  await open(page, system.url, w);
  await review(page);
  await page.route('**' + root(w) + '/snapshots', async (r) => {
    if (r.request().method() === 'POST') {
      await r.fetch();
      await r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
    } else await r.continue();
  });
  await page
    .getByRole('button', { name: 'Spara denna historik', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText(
    'Det gick inte att spara',
  );
  await command(
    page,
    system.url,
    root(w) + '/accounts/' + row.id + '/edit',
    editInput(row, { amount: '99' }),
  );
  await page.unroute('**' + root(w) + '/snapshots');
  await capture(page);
  await expect(history(page).getByRole('article')).toHaveCount(1);
  await history(page).getByText('Visa detaljer', { exact: true }).click();
  await expect(history(page)).toContainText('0,10');
});
for (const target of ['list', 'detail', 'archive'] as const)
  test(
    'collaborates only on shared records and clears revoked ' +
      target +
      ' reads',
    async ({ page, browser, system }) => {
      const other = await browser.newContext(),
        member = await other.newPage();
      try {
        const a = await login(page, system.url, 'finance-owner@example.test'),
          b = await login(member, system.url, 'finance-member@example.test');
        await command(
          page,
          system.url,
          root(a.personalWorkspaceId) + '/accounts',
          input('Privata siffror'),
        );
        const group = await command(page, system.url, '/api/groups', {
          name: 'Vännernas ekonomi',
        });
        const invitation = await command(
          page,
          system.url,
          '/api/groups/' + group.id + '/invitations',
          { email: 'finance-member@example.test' },
        );
        await command(
          member,
          system.url,
          '/api/invitations/' +
            new URL(invitation.url).pathname.split('/').pop() +
            '/accept',
          {},
        );
        const w = (
          await (
            await page.request.get(system.url + '/api/groups/' + group.id)
          ).json()
        ).workspaceId;
        await command(
          page,
          system.url,
          root(w) + '/accounts',
          input('Gemensam post'),
        );
        await apiSnapshot(page, system.url, w);
        await open(member, system.url, w);
        await expect(
          member.getByText('Privata siffror', { exact: true }),
        ).toHaveCount(0);
        await active(member)
          .getByRole('button', { name: 'Redigera', exact: true })
          .click();
        await member.getByLabel('Namn', { exact: true }).fill('Ändrad av vän');
        await save(member);
        expect(
          (
            await (
              await page.request.get(system.url + root(w) + '/accounts')
            ).json()
          ).accounts[0].title,
        ).toBe('Ändrad av vän');
        await draft(member, 'Privat utkast i gruppvyn');
        await command(
          page,
          system.url,
          '/api/groups/' + group.id + '/members/' + b.id,
          {},
          'DELETE',
        );
        if (target === 'list')
          await member
            .getByRole('button', { name: 'Uppdatera historik', exact: true })
            .click();
        else if (target === 'detail')
          await history(member)
            .getByText('Visa detaljer', { exact: true })
            .click();
        else
          await member
            .getByRole('button', { name: 'Visa arkiverade', exact: true })
            .click();
        await expect(
          member.getByText('Vännernas ekonomi', { exact: true }),
        ).toHaveCount(0);
        await expect(member.getByLabel('Namn', { exact: true })).toHaveCount(0);
      } finally {
        await other.close();
      }
    },
  );
for (const kind of ['account', 'snapshot'] as const)
  test(
    'keeps a newer ' + kind + ' draft after an earlier save completes',
    async ({ page, system }) => {
      const user = await login(
          page,
          system.url,
          'finance-race-' + kind + '@example.test',
        ),
        w = user.personalWorkspaceId;
      await open(page, system.url, w);
      if (kind === 'account') await draft(page, 'Tidigare post');
      else await review(page, 'Tidigare historik');
      let release!: () => void, started!: () => void;
      const held = new Promise<void>((r) => (release = r)),
        committed = new Promise<void>((r) => (started = r));
      const path = root(w) + (kind === 'account' ? '/accounts' : '/snapshots');
      await page.route('**' + path, async (r) => {
        if (r.request().method() === 'POST') {
          const response = await r.fetch();
          started();
          await held;
          await r.fulfill({ response });
        } else await r.continue();
      });
      await page
        .getByRole('button', {
          name: kind === 'account' ? 'Spara post' : 'Spara denna historik',
          exact: true,
        })
        .click();
      await committed;
      await page
        .getByRole('button', { name: 'Stäng formuläret', exact: true })
        .click();
      if (kind === 'account') await draft(page, 'Nytt utkast');
      else {
        await page
          .getByRole('button', { name: 'Spara historik', exact: true })
          .click();
        await page
          .getByLabel('Anteckning till historiken', { exact: true })
          .fill('Ny anteckning');
      }
      release();
      await expect(
        kind === 'account'
          ? active(page).getByRole('article')
          : history(page).getByRole('article'),
      ).toHaveCount(1);
      await expect(
        page.getByLabel(
          kind === 'account' ? 'Namn' : 'Anteckning till historiken',
          { exact: true },
        ),
      ).toHaveValue(kind === 'account' ? 'Nytt utkast' : 'Ny anteckning');
    },
  );
test('does not refetch an exited workspace or replace its new draft after a delayed save', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'finance-workspace@example.test'),
    w = user.personalWorkspaceId;
  const group = await command(page, system.url, '/api/groups', {
      name: 'Nästa ekonomiyta',
    }),
    g = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
  await open(page, system.url, w);
  await draft(page, 'Gammal yta');
  let release!: () => void,
    started!: () => void,
    exited = false,
    reads = 0;
  const held = new Promise<void>((r) => (release = r)),
    committed = new Promise<void>((r) => (started = r));
  await page.route('**' + root(w) + '**', async (r) => {
    if (r.request().method() === 'POST') {
      const response = await r.fetch();
      started();
      await held;
      await r.fulfill({ response });
    } else {
      if (exited) reads++;
      await r.continue();
    }
  });
  await page.getByRole('button', { name: 'Spara post', exact: true }).click();
  await committed;
  await page.evaluate((path) => {
    window.history.pushState({}, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, route(g));
  await expect(
    page.getByText('Nästa ekonomiyta', { exact: true }),
  ).toBeVisible();
  exited = true;
  await draft(page, 'Rätt yta');
  release();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Rätt yta',
  );
  expect(reads).toBe(0);
});
test('retains an inaccessible draft during read failures and accepts server-supported zones absent from the browser', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'finance-recovery@example.test'),
    w = user.personalWorkspaceId;
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/planning-settings',
    { timeZone: 'America/Coyhaique' },
  );
  await page.addInitScript(() => {
    const original = Intl.DateTimeFormat;
    Intl.DateTimeFormat = new Proxy(original, {
      construct(target, args) {
        if (args[1]?.timeZone === 'America/Coyhaique')
          throw new RangeError('old browser');
        return Reflect.construct(target, args);
      },
    });
  });
  await open(page, system.url, w);
  await draft(page, 'Bevarat utkast');
  await page.route('**' + root(w) + '/accounts', (r) =>
    r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
  );
  await page
    .getByRole('button', { name: 'Uppdatera ekonomi', exact: true })
    .click();
  await expect(page.getByLabel('Namn', { exact: true })).toBeHidden();
  await page.unroute('**' + root(w) + '/accounts');
  await page.getByRole('button', { name: 'Försök igen', exact: true }).click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Bevarat utkast',
  );
});
test('paginates archived accounts and summary-only history without losing entries', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'finance-pages@example.test'),
    w = user.personalWorkspaceId;
  await system.seedFinanceHistory(w, user.id);
  await open(page, system.url, w);
  await expect(history(page).getByRole('article')).toHaveCount(50);
  await page
    .getByRole('button', { name: 'Äldre historik', exact: true })
    .click();
  await expect(history(page).getByRole('article')).toHaveCount(1);
  await page
    .getByRole('button', { name: 'Nyare historik', exact: true })
    .click();
  await expect(history(page).getByRole('article')).toHaveCount(50);
  await page
    .getByRole('button', { name: 'Visa arkiverade', exact: true })
    .click();
  const archive = page.getByRole('region', {
    name: 'Arkiverade poster',
    exact: true,
  });
  await expect(archive.getByRole('article')).toHaveCount(50);
  await page.getByRole('button', { name: 'Äldre poster', exact: true }).click();
  await expect(archive.getByRole('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Nyare poster', exact: true }).click();
  await expect(archive.getByRole('article')).toHaveCount(50);
});
test('preserves the local finance return path after anonymous sign-in', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'finance-return@example.test');
  await page.context().clearCookies();
  await page.goto(system.url + route(user.personalWorkspaceId));
  await page
    .getByRole('link', { name: 'Logga in eller skapa konto', exact: true })
    .click();
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(
    route(user.personalWorkspaceId),
  );
});

test('keeps an uncertain capture frozen until its original request is resolved', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'finance-uncertain@example.test'),
    w = user.personalWorkspaceId;
  const row = await command(
    page,
    system.url,
    root(w) + '/accounts',
    input('Ursprunglig', '0.10'),
  );
  await open(page, system.url, w);
  await review(page, 'Behåll den ursprungliga bilden');
  await page.route('**' + root(w) + '/snapshots', async (r) => {
    if (r.request().method() === 'POST') {
      await r.fetch();
      await r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
    } else await r.continue();
  });
  await page
    .getByRole('button', { name: 'Spara denna historik', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText(
    'Det gick inte att spara',
  );
  await command(
    page,
    system.url,
    root(w) + '/accounts/' + row.id + '/edit',
    editInput(row, { amount: '99' }),
  );
  await expect(
    page.getByRole('button', { name: 'Förhandsgranska historik', exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByLabel('Anteckning till historiken', { exact: true }),
  ).toBeDisabled();
  await expect(page.getByLabel('Avser datum', { exact: true })).toBeDisabled();
  await page.unroute('**' + root(w) + '/snapshots');
  await capture(page);
  await expect(history(page).getByRole('article')).toHaveCount(1);
  await history(page).getByText('Visa detaljer', { exact: true }).click();
  await expect(history(page)).toContainText('0,10');
  await expect(history(page)).toContainText('Behåll den ursprungliga bilden');
});
for (const operation of ['edit', 'capture', 'archive'] as const)
  test(
    'preserves confirmed ' + operation + ' when follow-up history reads fail',
    async ({ page, system }) => {
      const user = await login(
          page,
          system.url,
          'finance-read-' + operation + '@example.test',
        ),
        w = user.personalWorkspaceId;
      await command(
        page,
        system.url,
        root(w) + '/accounts',
        input('Bekräftad post'),
      );
      await open(page, system.url, w);
      if (operation === 'capture') await review(page);
      else {
        await active(page)
          .getByRole('button', { name: 'Redigera', exact: true })
          .click();
        await page.getByLabel('Namn', { exact: true }).fill('Bekräftat namn');
      }
      await page.route('**' + root(w) + '/snapshots', async (r) => {
        if (r.request().method() === 'GET')
          await r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
        else await r.continue();
      });
      if (operation === 'capture') {
        await capture(page);
        await expect(page.getByRole('status')).toContainText(
          'Historiken är sparad.',
        );
      } else if (operation === 'edit') {
        await save(page);
        await expect(page.getByRole('status')).toContainText(
          'Posten är sparad.',
        );
        await expect(active(page)).toContainText('Bekräftat namn');
      } else {
        await active(page)
          .getByRole('button', { name: 'Arkivera', exact: true })
          .click();
        await expect(page.getByLabel('Namn', { exact: true })).toHaveCount(0);
        await expect(active(page).getByRole('article')).toHaveCount(0);
      }
      await expect(history(page).getByRole('alert')).toBeVisible();
      await expect(
        page.getByText('Det gick inte att spara. Försök igen.', {
          exact: true,
        }),
      ).toHaveCount(0);
      await page.unroute('**' + root(w) + '/snapshots');
      await page
        .getByRole('button', { name: 'Uppdatera historik', exact: true })
        .click();
      await expect(history(page).getByRole('alert')).toHaveCount(0);
      const records = await (
        await page.request.get(system.url + root(w) + '/snapshots')
      ).json();
      expect(records.items).toHaveLength(operation === 'capture' ? 1 : 0);
    },
  );
test('preserves a preview conflict when follow-up history reads fail', async ({
  page,
  system,
}) => {
  const user = await login(
      page,
      system.url,
      'finance-read-conflict@example.test',
    ),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await review(page, 'Utkastet är kvar');
  await command(
    page,
    system.url,
    root(w) + '/accounts',
    input('Nytt underlag'),
  );
  await page.route('**' + root(w) + '/snapshots', async (r) => {
    if (r.request().method() === 'GET')
      await r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
    else await r.continue();
  });
  await page
    .getByRole('button', { name: 'Spara denna historik', exact: true })
    .click();
  await expect(
    page.getByText(
      'Underlaget har ändrats. Förhandsgranska historiken igen innan du sparar.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByLabel('Anteckning till historiken', { exact: true }),
  ).toHaveValue('Utkastet är kvar');
  await page.unroute('**' + root(w) + '/snapshots');
  await page
    .getByRole('button', { name: 'Förhandsgranska historik', exact: true })
    .click();
  await capture(page);
  await expect(history(page).getByRole('article')).toHaveCount(1);
});
test('keeps long account titles inside an open mobile snapshot preview', async ({
  page,
  system,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const user = await login(
      page,
      system.url,
      'finance-long-preview@example.test',
    ),
    w = user.personalWorkspaceId;
  await command(
    page,
    system.url,
    root(w) + '/accounts',
    input('W'.repeat(80), '9999999999999.99'),
  );
  await open(page, system.url, w);
  await review(page, 'Manuell bild');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const width = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth,
      viewport: innerWidth,
    }));
    expect(width.content).toBeLessThanOrEqual(width.viewport);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath('finance-long-preview-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
  await capture(page);
  await expect(history(page).getByRole('article')).toHaveCount(1);
});
test('releases an uncommitted uncertain capture after a definitive preview conflict', async ({
  page,
  system,
}) => {
  const user = await login(
      page,
      system.url,
      'finance-uncommitted@example.test',
    ),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await review(page, 'Behåll utkastet');
  await page.route('**' + root(w) + '/snapshots', async (r) => {
    if (r.request().method() === 'POST')
      await r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
    else await r.continue();
  });
  await page
    .getByRole('button', { name: 'Spara denna historik', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText(
    'Det gick inte att spara',
  );
  await expect(
    page.getByLabel('Anteckning till historiken', { exact: true }),
  ).toBeDisabled();
  await command(
    page,
    system.url,
    root(w) + '/accounts',
    input('Tillkom efter försöket'),
  );
  await page.unroute('**' + root(w) + '/snapshots');
  await page
    .getByRole('button', { name: 'Spara denna historik', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('Underlaget har ändrats');
  await expect(
    page.getByLabel('Anteckning till historiken', { exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByLabel('Anteckning till historiken', { exact: true }),
  ).toHaveValue('Behåll utkastet');
  await page
    .getByRole('button', { name: 'Förhandsgranska historik', exact: true })
    .click();
  await capture(page);
  await expect(history(page).getByRole('article')).toHaveCount(1);
  await history(page).getByText('Visa detaljer', { exact: true }).click();
  await expect(history(page)).toContainText('Tillkom efter försöket');
});
test('restores keyboard focus to an enabled action at account capacity', async ({
  page,
  system,
}) => {
  const user = await login(
      page,
      system.url,
      'finance-capacity-focus@example.test',
    ),
    w = user.personalWorkspaceId;
  await system.seedFinanceCapacity(w);
  await open(page, system.url, w);
  await draft(page, 'Hundrade posten');
  await save(page);
  const fallback = page.getByRole('button', {
    name: 'Spara historik',
    exact: true,
  });
  await expect(
    page.getByRole('button', { name: 'Ny post', exact: true }),
  ).toBeDisabled();
  await expect(fallback).toBeFocused();
  const row = active(page).getByRole('article', {
    name: 'Hundrade posten',
    exact: true,
  });
  await row.getByRole('button', { name: 'Redigera', exact: true }).click();
  await page.getByLabel('Belopp', { exact: true }).fill('2');
  await save(page);
  await expect(fallback).toBeFocused();
  await row.getByRole('button', { name: 'Arkivera', exact: true }).click();
  await expect(active(page).getByRole('article')).toHaveCount(99);
  await page
    .getByRole('button', { name: 'Visa arkiverade', exact: true })
    .click();
  const archive = page.getByRole('region', {
    name: 'Arkiverade poster',
    exact: true,
  });
  await archive
    .getByRole('article', { name: 'Hundrade posten', exact: true })
    .getByRole('button', { name: 'Återställ', exact: true })
    .click();
  await expect(active(page).getByRole('article')).toHaveCount(100);
  await expect(fallback).toBeFocused();
});

test('returns focus after saving even when an animation frame precedes the render commit', async ({
  page,
  system,
}) => {
  const user = await login(
    page,
    system.url,
    'finance-early-frame@example.test',
  );
  await system.seedFinanceCapacity(user.personalWorkspaceId);
  await open(page, system.url, user.personalWorkspaceId);
  await draft(page, 'Post med tidig bildruta');
  // Reproduce the ordering observed under CPU throttling: the frame callback
  // runs before React commits the newly available action buttons.
  await page.evaluate(() => {
    window.requestAnimationFrame = (callback) => {
      queueMicrotask(() => callback(performance.now()));
      return 1;
    };
  });
  await save(page);
  await expect(
    page.getByRole('button', { name: 'Ny post', exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Spara historik', exact: true }),
  ).toBeFocused();
});

test('preserves a later focus choice while saving an account', async ({
  page,
  system,
}) => {
  const user = await login(
    page,
    system.url,
    'finance-later-focus@example.test',
  );
  await open(page, system.url, user.personalWorkspaceId);
  await draft(page, 'Post med senare fokus');
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**' + root(user.personalWorkspaceId) + '/accounts',
    async (route) => {
      if (route.request().method() === 'POST') await held;
      await route.continue();
    },
  );
  await page.getByRole('button', { name: 'Spara post', exact: true }).click();
  const later = page.getByRole('link', {
    name: 'Hoppa till innehåll',
    exact: true,
  });
  try {
    await later.focus();
  } finally {
    release();
  }
  await expect(page.getByLabel('Namn', { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Ny post', exact: true }),
  ).toBeVisible();
  await expect(later).toBeFocused();
});
