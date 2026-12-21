import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
const route = (w: string) => '/workspaces/' + w + '/finance/planning';
const root = (w: string) => '/api' + route(w);
type Kind = 'savings' | 'expenses';
const names = { savings: 'Sparplaner', expenses: 'Utgifter' };
const createNames = { savings: 'Ny sparplan', expenses: 'Ny utgift' };
async function command(
  page: Page,
  base: string,
  path: string,
  body: object,
  method = 'POST',
) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const result = await page.request.fetch(base + path, {
    method,
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data: body,
  });
  expect(result.ok(), await result.text()).toBe(true);
  return result.json();
}
async function login(page: Page, base: string, email: string) {
  await command(page, base, '/api/development/accounts', {
    email,
    displayName: email.split('@')[0],
  });
  await command(page, base, '/api/onboarding', {});
  return (await (await page.request.get(base + '/api/session')).json()).user;
}
async function open(page: Page, base: string, w: string) {
  await page.goto(base + route(w));
  await expect(
    page.getByRole('heading', { name: 'Sparande och utgifter', exact: true }),
  ).toBeVisible();
}
async function draft(page: Page, kind: Kind, title: string, amount = '0,10') {
  await page
    .getByRole('button', { name: createNames[kind], exact: true })
    .click();
  await expect(page.getByLabel('Namn', { exact: true })).toBeFocused();
  await page.getByLabel('Namn', { exact: true }).fill(title);
  await page.getByLabel('Belopp', { exact: true }).fill(amount);
  if (kind === 'savings') {
    await page.getByLabel('Från månad', { exact: true }).fill('2026-12');
    await page.getByLabel('Till månad', { exact: true }).fill('2027-01');
  } else await page.getByLabel('Datum', { exact: true }).fill('2027-01-15');
}
const active = (page: Page, kind: Kind) =>
  page.getByRole('region', { name: names[kind], exact: true });
const archived = (page: Page, kind: Kind) =>
  page.getByRole('region', { name: 'Arkiv – ' + names[kind], exact: true });
async function save(page: Page) {
  await page
    .getByRole('button', { name: 'Spara planering', exact: true })
    .click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveCount(0);
}
const input = (kind: Kind, title = 'API-plan') => ({
  id: crypto.randomUUID(),
  title,
  note: '',
  currency: 'SEK',
  amount: '0.10',
  ...(kind === 'savings'
    ? { startMonth: '2026-12', endMonth: '2027-01' }
    : { date: '2027-01-15' }),
});
const edit = (
  kind: Kind,
  r: Record<string, unknown>,
  changes: object = {},
) => ({
  id: r.id,
  title: r.title,
  note: r.note,
  currency: r.currency,
  amount: r.amount,
  archived: r.archived,
  expectedVersion: r.version,
  ...(kind === 'savings'
    ? { startMonth: r.startMonth, endMonth: r.endMonth, paused: r.paused }
    : { date: r.date, completed: r.completed }),
  ...changes,
});

test('shows exact monthly savings and expenses, inclusive ranges, separate overdue meaning and accessible themes', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'planning-flow@example.test'),
    w = u.personalWorkspaceId;
  await open(page, system.url, w);
  await page.getByLabel('Visa månad', { exact: true }).fill('2027-01');
  await draft(page, 'savings', 'Långt sparmål ' + 'x'.repeat(67));
  await save(page);
  await draft(page, 'savings', 'Andra sparandet', '0,20');
  await save(page);
  await draft(page, 'expenses', 'Planerad kostnad', '0,15');
  await save(page);
  const total = page.getByRole('region', {
    name: 'Planering SEK',
    exact: true,
  });
  await expect(total).toContainText('0,30');
  await expect(total).toContainText('0,15');
  await page.getByLabel('Visa månad', { exact: true }).fill('2026-11');
  await expect(total).toContainText('0,00');
  await expect(total).not.toContainText('0,30');
  await page.getByLabel('Visa månad', { exact: true }).fill('2026-12');
  await expect(total).toContainText('0,30');
  await page.getByLabel('Visa månad', { exact: true }).fill('2027-02');
  await expect(total).not.toContainText('0,30');
  await command(page, system.url, root(w) + '/expenses', {
    ...input('expenses', 'Förfallen kostnad'),
    date: '2000-01-01',
    amount: '0.40',
  });
  await page
    .getByRole('button', { name: 'Uppdatera planering', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Förfallna utgifter', exact: true }),
  ).toContainText('Förfallen kostnad');
  await expect(total).toContainText('Förfallna före idag');
  expect(
    (
      await (
        await page.request.get(
          system.url + '/api/workspaces/' + w + '/finance/accounts',
        )
      ).json()
    ).accounts,
  ).toHaveLength(0);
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
      path: info.outputPath('planning-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});
for (const kind of ['savings', 'expenses'] as const) {
  test(
    kind + ': changes status, edits, archives and restores',
    async ({ page, system }) => {
      const u = await login(
          page,
          system.url,
          'planning-status-' + kind + '@example.test',
        ),
        w = u.personalWorkspaceId;
      await open(page, system.url, w);
      await draft(page, kind, 'Min plan');
      await save(page);
      const row = active(page, kind).getByRole('article', {
        name: 'Min plan',
        exact: true,
      });
      await row
        .getByRole('button', {
          name: kind === 'savings' ? 'Pausa' : 'Markera klar',
          exact: true,
        })
        .click();
      await expect(row).toContainText(kind === 'savings' ? 'Pausad' : 'Klar');
      await row
        .getByRole('button', {
          name: kind === 'savings' ? 'Återuppta' : 'Markera öppen',
          exact: true,
        })
        .click();
      await row.getByRole('button', { name: 'Redigera', exact: true }).click();
      await expect(page.getByLabel('Valuta', { exact: true })).toBeDisabled();
      await page.getByLabel('Belopp', { exact: true }).fill('0,20');
      await save(page);
      await expect(row).toContainText('0,20');
      await row.getByRole('button', { name: 'Arkivera', exact: true }).click();
      await expect(row).toHaveCount(0);
      await active(page, kind)
        .getByRole('button', { name: 'Visa arkiverade', exact: true })
        .click();
      await archived(page, kind)
        .getByRole('button', { name: 'Återställ', exact: true })
        .click();
      await expect(row).toBeVisible();
    },
  );
  test(
    kind +
      ': retries a lost create response after a later edit with one identity and preserves conflicts until reload',
    async ({ page, system }) => {
      const u = await login(
          page,
          system.url,
          'planning-retry-' + kind + '@example.test',
        ),
        w = u.personalWorkspaceId,
        path = root(w) + '/' + kind;
      await open(page, system.url, w);
      await draft(page, kind, 'Ursprunglig');
      await page.route('**' + path, async (r) => {
        await r.fetch();
        await r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
      });
      await page
        .getByRole('button', { name: 'Spara planering', exact: true })
        .click();
      await expect(page.getByRole('alert')).toContainText(
        'Det gick inte att spara',
      );
      const r = (await (await page.request.get(system.url + root(w))).json())[
        kind
      ][0];
      await command(
        page,
        system.url,
        path + '/' + r.id + '/edit',
        edit(kind, r, { title: 'Ändrad i annan flik' }),
      );
      await expect(page.getByLabel('Namn', { exact: true })).toBeDisabled();
      await page.unroute('**' + path);
      await save(page);
      await expect(active(page, kind).getByRole('article')).toHaveCount(1);
      const row = active(page, kind).getByRole('article', {
        name: 'Ändrad i annan flik',
        exact: true,
      });
      await row.getByRole('button', { name: 'Redigera', exact: true }).click();
      await page.getByLabel('Namn', { exact: true }).fill('Mitt utkast');
      const latest = (
        await (await page.request.get(system.url + root(w))).json()
      )[kind][0];
      await command(
        page,
        system.url,
        path + '/' + r.id + '/edit',
        edit(kind, latest, { title: 'Senaste serverversion' }),
      );
      await page
        .getByRole('button', { name: 'Spara planering', exact: true })
        .click();
      await expect(page.getByRole('alert')).toContainText('har ändrats');
      await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
        'Mitt utkast',
      );
      await page
        .getByRole('button', { name: 'Läs in senaste versionen', exact: true })
        .click();
      await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
        'Senaste serverversion',
      );
    },
  );
  test(
    kind +
      ': capacity counts paused/completed and restores focus to an enabled action; archive pagination is complete',
    async ({ page, system }) => {
      const u = await login(
          page,
          system.url,
          'planning-capacity-' + kind + '@example.test',
        ),
        w = u.personalWorkspaceId;
      await system.seedFinancePlanning(w, kind);
      await open(page, system.url, w);
      await draft(page, kind, 'Hundrade planen');
      await save(page);
      await expect(
        page.getByRole('button', { name: createNames[kind], exact: true }),
      ).toBeDisabled();
      await expect(
        page.getByRole('button', { name: 'Uppdatera planering', exact: true }),
      ).toBeFocused();
      await active(page, kind)
        .getByRole('button', { name: 'Visa arkiverade', exact: true })
        .click();
      await expect(archived(page, kind).getByRole('article')).toHaveCount(50);
      await archived(page, kind)
        .getByRole('button', { name: 'Äldre poster', exact: true })
        .click();
      await expect(archived(page, kind).getByRole('article')).toHaveCount(1);
      await archived(page, kind)
        .getByRole('button', { name: 'Återställ', exact: true })
        .click();
      await expect(page.getByRole('alert')).toContainText('100');
      await active(page, kind)
        .getByRole('article', { name: 'Hundrade planen', exact: true })
        .getByRole('button', { name: 'Arkivera', exact: true })
        .click();
      await archived(page, kind)
        .getByRole('button', { name: 'Återställ', exact: true })
        .click();
      await expect(active(page, kind).getByRole('article')).toHaveCount(100);
      await expect(
        page.getByRole('button', { name: 'Uppdatera planering', exact: true }),
      ).toBeFocused();
    },
  );
}
test('keeps a newer editor and workspace draft after an earlier response arrives', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'planning-race@example.test'),
    w = u.personalWorkspaceId;
  const group = await command(page, system.url, '/api/groups', {
      name: 'Nästa yta',
    }),
    g = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
  await open(page, system.url, w);
  await draft(page, 'savings', 'Tidigare plan');
  let release!: () => void,
    started!: () => void,
    reads = 0,
    exited = false;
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
  await page
    .getByRole('button', { name: 'Spara planering', exact: true })
    .click();
  await committed;
  await page
    .getByRole('button', { name: 'Stäng formuläret', exact: true })
    .click();
  await draft(page, 'expenses', 'Nytt utkast');
  release();
  await expect(active(page, 'savings').getByRole('article')).toHaveCount(1);
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Nytt utkast',
  );
  await page.unroute('**' + root(w) + '**');
  // A second delayed write finishes after a full workspace change.
  let releaseSecond!: () => void, startedSecond!: () => void;
  const heldSecond = new Promise<void>((r) => (releaseSecond = r)),
    committedSecond = new Promise<void>((r) => (startedSecond = r));
  await page.route('**' + root(w) + '**', async (r) => {
    if (r.request().method() === 'POST') {
      const response = await r.fetch();
      startedSecond();
      await heldSecond;
      await r.fulfill({ response });
    } else {
      if (exited) reads++;
      await r.continue();
    }
  });
  await page
    .getByRole('button', { name: 'Spara planering', exact: true })
    .click();
  await committedSecond;
  await page.evaluate((path) => {
    history.pushState({}, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, route(g));
  await expect(page.getByText('Nästa yta', { exact: true })).toBeVisible();
  exited = true;
  await draft(page, 'savings', 'Rätt arbetsyta');
  releaseSecond();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Rätt arbetsyta',
  );
  expect(reads).toBe(0);
});
test('keeps confirmed writes when an archive read fails and preserves drafts during main read recovery', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'planning-recovery@example.test'),
    w = u.personalWorkspaceId;
  await open(page, system.url, w);
  await active(page, 'savings')
    .getByRole('button', { name: 'Visa arkiverade', exact: true })
    .click();
  await draft(page, 'savings', 'Bekräftad plan');
  await page.route('**' + root(w) + '/savings/archived', (r) =>
    r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
  );
  await save(page);
  await expect(page.getByRole('status')).toContainText('Planeringen är sparad');
  await expect(active(page, 'savings')).toContainText('Bekräftad plan');
  await page.unroute('**' + root(w) + '/savings/archived');
  await archived(page, 'savings')
    .getByRole('button', { name: 'Försök igen', exact: true })
    .click();
  await draft(page, 'expenses', 'Bevarat utkast');
  await page.route('**' + root(w), (r) =>
    r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
  );
  await page
    .getByRole('button', { name: 'Uppdatera planering', exact: true })
    .click();
  await expect(page.getByLabel('Namn', { exact: true })).toBeHidden();
  await page.unroute('**' + root(w));
  await page.getByRole('button', { name: 'Försök igen', exact: true }).click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue(
    'Bevarat utkast',
  );
});
test('clears revoked group drafts and rejects direct private access', async ({
  page,
  browser,
  system,
}) => {
  const context = await browser.newContext(),
    member = await context.newPage();
  try {
    const a = await login(page, system.url, 'planning-owner@example.test'),
      b = await login(member, system.url, 'planning-member@example.test');
    const group = await command(page, system.url, '/api/groups', {
      name: 'Gemensamma avsikter',
    });
    const invitation = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'planning-member@example.test' },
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
    expect(
      (
        await member.request.get(system.url + root(a.personalWorkspaceId))
      ).status(),
    ).toBe(404);
    await open(member, system.url, w);
    await draft(member, 'savings', 'Gemensamt utkast');
    await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/members/' + b.id,
      {},
      'DELETE',
    );
    await member
      .getByRole('button', { name: 'Uppdatera planering', exact: true })
      .click();
    await expect(member.getByLabel('Namn', { exact: true })).toHaveCount(0);
    await expect(
      member.getByText('Gemensamma avsikter', { exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});
test('returns through the entire anonymous development sign-in to monthly planning', async ({
  page,
  system,
}) => {
  const email = 'planning-return@example.test',
    u = await login(page, system.url, email);
  await page.context().clearCookies();
  await page.goto(system.url + route(u.personalWorkspaceId));
  await page
    .getByRole('link', { name: 'Logga in eller skapa konto', exact: true })
    .click();
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(
    route(u.personalWorkspaceId),
  );
  await page.getByLabel('E-post för testkonto', { exact: true }).fill(email);
  await page.getByLabel('Namn', { exact: true }).fill('Planeraren');
  await page
    .getByRole('button', { name: 'Fortsätt med testkonto', exact: true })
    .click();
  await expect(page).toHaveURL(system.url + route(u.personalWorkspaceId));
  await expect(
    page.getByRole('heading', { name: 'Sparande och utgifter', exact: true }),
  ).toBeVisible();
});

test('reconciles an archived record after a stale first archive response arrives', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'planning-archive-race@example.test'),
    w = u.personalWorkspaceId;
  await command(
    page,
    system.url,
    root(w) + '/savings',
    input('savings', 'Arkiverad under läsning'),
  );
  await open(page, system.url, w);
  let release!: () => void,
    started!: () => void,
    first = true;
  const held = new Promise<void>((r) => (release = r)),
    loaded = new Promise<void>((r) => (started = r));
  await page.route('**' + root(w) + '/savings/archived', async (r) => {
    const response = await r.fetch();
    if (first) {
      first = false;
      started();
      await held;
    }
    await r.fulfill({ response });
  });
  await active(page, 'savings')
    .getByRole('button', { name: 'Visa arkiverade', exact: true })
    .click();
  await loaded;
  const committed = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/edit'),
  );
  const refreshing = page.waitForRequest(
    (r) => r.method() === 'GET' && new URL(r.url()).pathname === root(w),
  );
  await active(page, 'savings')
    .getByRole('button', { name: 'Arkivera', exact: true })
    .click();
  await committed;
  await refreshing;
  release();
  await expect(active(page, 'savings').getByRole('article')).toHaveCount(0);
  await expect(
    archived(page, 'savings').getByRole('article', {
      name: 'Arkiverad under läsning',
      exact: true,
    }),
  ).toBeVisible();
});
test('allows keyboard month replacement in text fallback and validates incomplete input without changing the displayed projection', async ({
  page,
  system,
}) => {
  const u = await login(
      page,
      system.url,
      'planning-month-keyboard@example.test',
    ),
    w = u.personalWorkspaceId;
  await command(
    page,
    system.url,
    root(w) + '/savings',
    input('savings', 'Avgränsat sparande'),
  );
  // Emulate an unsupported native month type for the entire page lifecycle,
  // including React's subsequent type assignments during controlled updates.
  await page.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'type',
    )!;
    Object.defineProperty(HTMLInputElement.prototype, 'type', {
      ...descriptor,
      set(value: string) {
        descriptor.set!.call(this, value === 'month' ? 'text' : value);
      },
    });
  });
  await open(page, system.url, w);
  const month = page.getByLabel('Visa månad', { exact: true });
  await expect(month).toHaveAttribute('type', 'text');
  await month.fill('');
  await month.pressSequentially('2027-01');
  await month.press('Tab');
  await expect(month).toHaveValue('2027-01');
  await expect(
    page.getByRole('region', { name: 'Planering SEK', exact: true }),
  ).toContainText('0,10');
  await month.fill('2027-');
  await month.press('Tab');
  await expect(month).toHaveAttribute('aria-invalid', 'true');
  await expect(month).toHaveValue('2027-');
  await expect(
    page.getByRole('region', { name: 'Planering SEK', exact: true }),
  ).toContainText('0,10');
  await month.fill('2027-02');
  await month.press('Tab');
  await expect(month).not.toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.getByText(
      'Ange en giltig månad mellan 1900-01 och 2200-12, i formatet ÅÅÅÅ-MM.',
      { exact: true },
    ),
  ).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'Planering SEK', exact: true }),
  ).toContainText('0,00');
});
