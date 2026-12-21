import { reminderTransitionDates } from './reminder-dates';
import { resolveReminderTime } from '../packages/database/src/reminder-time';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
const route = (w: string) => '/workspaces/' + w + '/reminders';
const root = (w: string) => '/api' + route(w);
const future = () => new Date(Date.now() + 86400000).toISOString().slice(0, 16);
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
    page.getByRole('heading', { name: 'Påminnelser', exact: true }),
  ).toBeVisible();
}
async function draft(page: Page, title: string) {
  await page
    .getByRole('button', { name: 'Ny påminnelse', exact: true })
    .click();
  await expect(page.getByLabel('Titel', { exact: true })).toBeFocused();
  await page.getByLabel('Titel', { exact: true }).fill(title);
  await page.getByLabel('Datum och tid', { exact: true }).fill(future());
}
async function enable(page: Page) {
  await page
    .getByRole('button', { name: 'Aktivera mina påminnelser', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Ny påminnelse', exact: true }),
  ).toBeVisible();
}
async function save(page: Page) {
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await expect(page.getByLabel('Titel', { exact: true })).toHaveCount(0);
}
const pending = (page: Page) =>
  page.getByRole('region', { name: 'Väntande påminnelser', exact: true });
const inbox = (page: Page) =>
  page.getByRole('region', { name: 'Min inkorg', exact: true });
test('enables, edits, delivers, dismisses and cancels privately with keyboard and accessible themes', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'reminder-flow@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await expect(
    page.getByText('Dina påminnelser är avstängda.', { exact: true }),
  ).toBeVisible();
  await enable(page);
  await draft(page, 'Plats för återhämtning');
  await page
    .getByLabel('Datum i veckan (valfritt)', { exact: true })
    .fill('2026-12-23');
  await save(page);
  const item = pending(page).getByRole('article', {
    name: 'Plats för återhämtning',
    exact: true,
  });
  await expect(item).toContainText('UTC+00:00');
  await item.getByRole('button', { name: 'Redigera', exact: true }).click();
  await page.getByLabel('Titel', { exact: true }).fill('En lugn stund');
  await save(page);
  await system.deliverReminders(w);
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  const delivered = inbox(page).getByRole('article', {
    name: 'En lugn stund',
    exact: true,
  });
  await expect(delivered).toBeVisible();
  await expect(
    delivered.getByRole('link', { name: 'Öppna veckan', exact: true }),
  ).toHaveAttribute('href', '/workspaces/' + w + '/week/2026-12-21');
  await delivered.getByRole('button', { name: 'Avfärda', exact: true }).click();
  await expect(delivered).toHaveCount(0);
  await page.getByLabel('Visa även avfärdade', { exact: true }).check();
  await expect(delivered).toContainText('Avfärdad');
  await draft(page, 'Avbryt denna');
  await save(page);
  await pending(page)
    .getByRole('article', { name: 'Avbryt denna', exact: true })
    .getByRole('button', { name: 'Avbryt påminnelse', exact: true })
    .click();
  await draft(page, 'Avstängd kö');
  await save(page);
  await page
    .getByRole('button', { name: 'Stäng av mina påminnelser', exact: true })
    .click();
  await enable(page);
  await system.deliverReminders(w);
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  await expect(pending(page).getByRole('article')).toHaveCount(0);
  await expect(inbox(page).getByRole('article')).toHaveCount(1);
  await draft(page, 'Tangentbordsutkast');
  await page
    .getByRole('button', { name: 'Stäng formuläret', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Ny påminnelse', exact: true }),
  ).toBeFocused();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({
      path: info.outputPath('reminders-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath('reminders-' + info.project.name + '.png'),
    fullPage: true,
  });
});
test('recovers a failed delivery and paginates dismissed history without duplicates', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'reminder-recovery@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await enable(page);
  await draft(page, 'Försök senare');
  await save(page);
  await system.deliverReminders(w, true);
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  await expect(pending(page)).toContainText('Leveransen kunde inte genomföras');
  // Keep the worker from accidentally relying on a fast mutation response.
  await page.route('**/reminders/*/retry', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await pending(page)
    .getByRole('button', { name: 'Försök leverera igen', exact: true })
    .click();
  await expect(pending(page)).toContainText('Väntar på leverans');
  await system.deliverReminders(w);
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  await expect(inbox(page).getByRole('article')).toHaveCount(1);
  await inbox(page)
    .getByRole('button', { name: 'Avfärda', exact: true })
    .click();
  await system.seedReminderHistory(w, user.id);
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  await expect(inbox(page).getByRole('article')).toHaveCount(50);
  await page
    .getByRole('button', { name: 'Äldre påminnelser', exact: true })
    .click();
  await expect(inbox(page).getByRole('article')).toHaveCount(1);
  await page.getByLabel('Visa även avfärdade', { exact: true }).check();
  await expect(inbox(page).getByRole('article')).toHaveCount(50);
  await expect(
    page.getByRole('button', { name: 'Nyare påminnelser', exact: true }),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Äldre påminnelser', exact: true })
    .click();
  await expect(inbox(page).getByRole('article')).toHaveCount(2);
});
test('retains a stable create identity after response loss and reloads a stale edit explicitly', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'reminder-conflict@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await enable(page);
  await draft(page, 'En enda post');
  await page.route('**' + root(w), async (r) => {
    if (r.request().method() === 'POST') {
      await r.fetch();
      await r.abort('failed');
    } else await r.continue();
  });
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText(
    'Det gick inte att spara',
  );
  await page.unroute('**' + root(w));
  await save(page);
  await expect(pending(page).getByRole('article')).toHaveCount(1);
  const row = (await (await page.request.get(system.url + root(w))).json())
    .reminders[0];
  await pending(page)
    .getByRole('button', { name: 'Redigera', exact: true })
    .click();
  await page.getByLabel('Titel', { exact: true }).fill('Mitt utkast');
  const body = {
    id: row.id,
    title: 'Ändrad i annan flik',
    localStart: row.localStart,
    timeZone: row.timeZone,
    disambiguation: row.disambiguation,
    weekStart: row.weekStart,
    expectedVersion: row.version,
  };
  await command(page, system.url, root(w) + '/' + row.id + '/edit', body);
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('har ändrats');
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(
    'Mitt utkast',
  );
  await page
    .getByRole('button', { name: 'Läs in senaste versionen', exact: true })
    .click();
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(
    'Ändrad i annan flik',
  );
});
test('clears a revoked group frame on a direct inbox denial and keeps member reminders separate', async ({
  page,
  browser,
  system,
}) => {
  const other = await browser.newContext(),
    member = await other.newPage();
  try {
    await login(page, system.url, 'reminder-owner@example.test');
    const b = await login(member, system.url, 'reminder-member@example.test');
    const group = await command(page, system.url, '/api/groups', {
      name: 'Vännernas privata påminnelser',
    });
    const invitation = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'reminder-member@example.test' },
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
      '/api/workspaces/' + w + '/planning-settings',
      { timeZone: 'UTC' },
    );
    await open(page, system.url, w);
    await enable(page);
    await draft(page, 'Ägarens privata ord');
    await save(page);
    await open(member, system.url, w);
    await expect(
      member.getByText('Ägarens privata ord', { exact: true }),
    ).toHaveCount(0);
    await enable(member);
    await draft(member, 'Medlemmens utkast');
    await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/members/' + b.id,
      {},
      'DELETE',
    );
    // Leave the cached outer frame untouched; only an inbox GET gets the denial.
    await member.getByLabel('Visa även avfärdade', { exact: true }).check();
    await expect(
      member.getByText('Vännernas privata påminnelser', { exact: true }),
    ).toHaveCount(0);
    await expect(member.getByLabel('Titel', { exact: true })).toHaveCount(0);
  } finally {
    await other.close();
  }
});
test('keeps new drafts when an old editor finishes and never refetches an exited workspace', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'reminder-race@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await enable(page);
  await draft(page, 'Gammal begäran');
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  let committed!: () => void;
  const started = new Promise<void>((r) => {
    committed = r;
  });
  await page.route('**' + root(w), async (r) => {
    if (r.request().method() === 'POST') {
      const response = await r.fetch();
      committed();
      await gate;
      await r.fulfill({ response });
    } else await r.continue();
  });
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await started;
  await page
    .getByRole('button', { name: 'Stäng formuläret', exact: true })
    .click();
  await draft(page, 'Nytt utkast');
  release();
  await expect(
    pending(page).getByRole('article', { name: 'Gammal begäran', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(
    'Nytt utkast',
  );
  await page.unroute('**' + root(w));
  const group = await command(page, system.url, '/api/groups', {
    name: 'Annan yta',
  });
  const g = (
    await (
      await page.request.get(system.url + '/api/groups/' + group.id)
    ).json()
  ).workspaceId;
  let releaseOld!: () => void;
  const oldGate = new Promise<void>((r) => {
    releaseOld = r;
  });
  let oldCommitted!: () => void;
  const oldStarted = new Promise<void>((r) => {
    oldCommitted = r;
  });
  let exited = false,
    reads = 0;
  await page.route('**' + root(w) + '**', async (r) => {
    if (r.request().method() === 'POST') {
      const response = await r.fetch();
      oldCommitted();
      await oldGate;
      await r.fulfill({ response });
    } else {
      if (exited) reads++;
      await r.continue();
    }
  });
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await oldStarted;
  await page.evaluate((path) => {
    history.pushState({}, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, route(g));
  await expect(page.getByText('Annan yta', { exact: true })).toBeVisible();
  exited = true;
  releaseOld();
  await enable(page);
  await draft(page, 'Gruppens eget utkast');
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(
    'Gruppens eget utkast',
  );
  expect(reads).toBe(0);
});
test('keeps stored offsets readable without browser zone support and returns after anonymous login', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'reminder-zone@example.test'),
    w = user.personalWorkspaceId;
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/planning-settings',
    { timeZone: 'America/Coyhaique' },
  );
  await command(page, system.url, root(w) + '/preferences', {
    enabled: true,
    expectedVersion: 0,
  });
  const body = {
    id: crypto.randomUUID(),
    title: 'Tid i min zon',
    localStart: future(),
    timeZone: 'America/Coyhaique',
    disambiguation: 'reject',
    weekStart: null,
  };
  await command(page, system.url, root(w), body);
  await page.addInitScript(() => {
    const Original = Intl.DateTimeFormat;
    Intl.DateTimeFormat = new Proxy(Original, {
      construct(target, args) {
        if (args[1]?.timeZone === 'America/Coyhaique')
          throw new RangeError('older zone database');
        return Reflect.construct(target, args);
      },
    });
  });
  await open(page, system.url, w);
  await expect(pending(page)).toContainText('America/Coyhaique');
  await expect(pending(page)).toContainText('UTC-03:00');
  await page.context().clearCookies();
  await page.goto(system.url + route(w));
  await page
    .getByRole('link', { name: 'Logga in eller skapa konto', exact: true })
    .click();
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(route(w));
});

test('requires explicit repeated-hour choices, rejects clock gaps and retains drafts through transient reads', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'reminder-dst@example.test'),
    w = user.personalWorkspaceId;
  const { gap, fold } = reminderTransitionDates(new Date());
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/planning-settings',
    { timeZone: gap.timeZone },
  );
  await open(page, system.url, w);
  await enable(page);
  await draft(page, 'Tidsomställning');
  await page.getByLabel('Datum och tid', { exact: true }).fill(gap.localStart);
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('klockslaget finns inte');
  await page
    .getByRole('button', { name: 'Stäng formuläret', exact: true })
    .click();
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/planning-settings',
    { timeZone: fold.timeZone },
  );
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  await draft(page, 'Tidsomställning');
  await page.getByLabel('Datum och tid', { exact: true }).fill(fold.localStart);
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('inträffar två gånger');
  await page
    .getByLabel('Om klockslaget inträffar två gånger', { exact: true })
    .selectOption('earlier');
  await save(page);
  await draft(page, 'Andra klockslaget');
  await page.getByLabel('Datum och tid', { exact: true }).fill(fold.localStart);
  await page
    .getByLabel('Om klockslaget inträffar två gånger', { exact: true })
    .selectOption('later');
  await save(page);
  await expect(
    pending(page).getByRole('article', {
      name: 'Tidsomställning',
      exact: true,
    }),
  ).toContainText(
    'UTC' +
      resolveReminderTime({ ...fold, disambiguation: 'earlier' }, new Date())
        .sourceOffset,
  );
  await expect(
    pending(page).getByRole('article', {
      name: 'Andra klockslaget',
      exact: true,
    }),
  ).toContainText(
    'UTC' +
      resolveReminderTime({ ...fold, disambiguation: 'later' }, new Date())
        .sourceOffset,
  );
  const rows = (await (await page.request.get(system.url + root(w))).json())
    .reminders;
  expect(Date.parse(rows[1].dueAt) - Date.parse(rows[0].dueAt)).toBe(3600000);
  await draft(page, 'Utkastet är kvar');
  await page.route('**' + root(w) + '/context', (r) =>
    r.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'UNAVAILABLE' }),
    }),
  );
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  await expect(page.getByLabel('Titel', { exact: true })).toBeHidden();
  await page.unroute('**' + root(w) + '/context');
  await page.getByRole('button', { name: 'Försök igen', exact: true }).click();
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(
    'Utkastet är kvar',
  );
});
