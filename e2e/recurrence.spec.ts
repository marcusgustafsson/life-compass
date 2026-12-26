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
  expect(r.ok(), await r.text()).toBe(true);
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
const route = (w: string) => '/workspaces/' + w + '/recurrence';
async function draft(
  page: Page,
  title: string,
  start = '2090-01-01',
  until = '2090-01-03',
) {
  await page.getByRole('button', { name: 'Ny serie', exact: true }).click();
  await page.getByLabel('Seriens namn').fill(title);
  await page.getByLabel('Första tillfället', { exact: true }).fill(start);
  await page.getByLabel('Upprepa till och med').fill(until);
}
test('previews, creates, changes and stops a task series while completed checklist history remains', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'recurrence@example.test'),
    w = user.personalWorkspaceId,
    p = '/api/workspaces/' + w;
  await page.goto(system.url + route(w));
  await draft(page, 'Vattna växter');
  await page
    .getByLabel('Checklista – en punkt per rad')
    .fill('Fyll kannan\nVattna');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Förhandsgranskning' }),
  ).toBeFocused();
  await expect(
    page.getByText('3 nya tillfällen', { exact: true }),
  ).toBeVisible();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: info.outputPath('recurrence-' + colorScheme + '.png'),
      fullPage: true,
    });
    await info.attach(colorScheme, {
      path: info.outputPath('recurrence-' + colorScheme + '.png'),
      contentType: 'image/png',
    });
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole('button', { name: 'Skapa tillfällen', exact: true })
    .click();
  const card = page.getByRole('article', {
    name: 'Vattna växter',
    exact: true,
  });
  await expect(card).toBeVisible();
  const all = await (await page.request.get(system.url + p + '/tasks')).json(),
    first = all.tasks.find(
      (t: { plannedDate: string }) => t.plannedDate === '2090-01-01',
    );
  await page
    .getByRole('link', {
      name:
        info.project.name === 'mobile'
          ? 'Uppgifter'
          : 'Uppgifter & checklistor',
      exact: true,
    })
    .click();
  const task = page
    .getByRole('article', { name: 'Vattna växter', exact: true })
    .filter({ hasText: 'Planerat datum: 2090-01-01' });
  // The normal task editor is the individual-exception path.
  await task
    .getByRole('button', { name: 'Redigera uppgift', exact: true })
    .click();
  await page
    .getByLabel('Status', { exact: true })
    .first()
    .selectOption('completed');
  await page
    .getByRole('checkbox', { name: 'Punkt 1 klar', exact: true })
    .check();
  await page
    .getByRole('button', { name: 'Spara uppgift', exact: true })
    .click();
  await expect(task.getByText(/^Klart ·/)).toBeVisible();
  const completed = (
    await (await page.request.get(system.url + p + '/tasks')).json()
  ).tasks.find((t: { id: string }) => t.id === first.id);
  expect(completed.status).toBe('completed');
  expect(completed.checklist[0].done).toBe(true);
  await page.goto(system.url + route(w));
  await card.getByRole('button', { name: 'Ändra framtida tillfällen' }).click();
  await page.getByLabel('Ändra från och med').fill('2090-01-01');
  await page
    .getByLabel('Första tillfället', { exact: true })
    .fill('2090-01-01');
  await page.getByLabel('Seriens namn').fill('Ny rytm');
  await page.getByLabel('Upprepa till och med').fill('2090-01-04');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await expect(
    page.getByText('1 tillfällen bevaras', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('2 tillfällen ställs in', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Bekräfta ändring' }).click();
  await page
    .getByRole('article', { name: 'Ny rytm', exact: true })
    .getByRole('button', { name: 'Stoppa framtida tillfällen' })
    .click();
  await page.getByLabel('Ändra från och med').fill('2090-01-01');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await page.getByRole('button', { name: 'Bekräfta stopp' }).click();
  await expect(
    page.getByText('Stoppad från 2090-01-01', { exact: true }),
  ).toBeVisible();
  const after = (
    await (await page.request.get(system.url + p + '/tasks')).json()
  ).tasks;
  expect(after.find((t: { id: string }) => t.id === completed.id)).toEqual(
    completed,
  );
  expect(
    after.filter(
      (t: { archived: boolean; status: string }) =>
        !t.archived && t.status !== 'completed',
    ),
  ).toHaveLength(0);
});
test('shows DST skips and ambiguous-clock errors and links a saved event to its series', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'recurrence-time@example.test'),
    w = user.personalWorkspaceId;
  await page.goto(system.url + route(w));
  await draft(page, 'Morgonstund', '2090-03-25', '2090-03-27');
  await page.getByLabel('Innehåll', { exact: true }).selectOption('event');
  await page.getByLabel('Typ av tid').selectOption('timed');
  await page.getByLabel('Starttid', { exact: true }).fill('2090-03-25T02:30');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await expect(
    page.getByText('2090-03-26 · Klockslaget finns inte', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  await page
    .getByRole('article', { name: 'Morgonstund', exact: true })
    .getByRole('link', { name: 'Visa tillfällen' })
    .click();
  await page
    .getByRole('button', { name: 'Redigera Morgonstund', exact: true })
    .click();
  await page.getByLabel('Händelsens namn').fill('Min egen morgon');
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await page.getByRole('link', { name: 'Till serien', exact: true }).click();
  await expect(
    page.getByRole('article', { name: 'Morgonstund', exact: true }),
  ).toBeVisible();
  await page.goto(system.url + '/workspaces/' + w + '/year/2090');
  await page.getByText('Återkommande i kalendern · 2').click({ timeout: 4000 });
  await expect(
    page.getByRole('link', { name: 'Min egen morgon', exact: true }),
  ).toHaveAttribute('href', /2090-03-25/);
  await expect(
    page.getByRole('link', { name: 'Morgonstund', exact: true }),
  ).toHaveAttribute('href', /2090-03-27/);
  await page.goto(system.url + route(w));
  await draft(page, 'Höst', '2090-10-28', '2090-10-30');
  await page.getByLabel('Innehåll', { exact: true }).selectOption('event');
  await page.getByLabel('Typ av tid').selectOption('timed');
  await page.getByLabel('Starttid', { exact: true }).fill('2090-10-28T02:30');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('två gånger');
  await page
    .getByLabel('När klockslaget inträffar två gånger')
    .selectOption('later');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await expect(
    page.getByText('3 nya tillfällen', { exact: true }),
  ).toBeVisible();
});
test('invalidates previews on draft changes and preserves a newer draft after a delayed creation', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'recurrence-delay@example.test'),
    w = user.personalWorkspaceId;
  await page.goto(system.url + route(w));
  await draft(page, 'Första');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await page.getByLabel('Seriens namn').fill('Uppdaterad');
  await expect(
    page.getByRole('button', { name: 'Skapa tillfällen' }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  let release!: () => void, arrived!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    ready = new Promise<void>((r) => (arrived = r));
  await page.route('**/api/workspaces/' + w + '/recurrence', async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    const response = await r.fetch();
    arrived();
    await gate;
    await r.fulfill({ response });
  });
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  await ready;
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await draft(page, 'Nyare utkast');
  release();
  await expect(page.getByLabel('Seriens namn')).toHaveValue('Nyare utkast');
  await page.unrouteAll({ behavior: 'wait' });
  await expect(page.getByLabel('Seriens namn')).toHaveValue('Nyare utkast');
  await expect(
    page.getByRole('article', { name: 'Uppdaterad', exact: true }),
  ).toBeVisible();
});
test('requires sign-in with a return path and hides private series from another account', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'recurrence-private@example.test'),
    w = user.personalWorkspaceId;
  await page.goto(system.url + route(w));
  await draft(page, 'Privat rytm');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  await expect(
    page.getByRole('article', { name: 'Privat rytm', exact: true }),
  ).toBeVisible();
  await page.context().clearCookies();
  await page.goto(system.url + route(w));
  await expect(
    page.getByRole('link', { name: 'Logga in eller skapa konto', exact: true }),
  ).toHaveAttribute(
    'href',
    '/account?returnTo=' + encodeURIComponent(route(w)),
  );
  await login(page, system.url, 'recurrence-other@example.test');
  await page.goto(system.url + route(w));
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('Privat rytm', { exact: true })).toHaveCount(0);
});

test('requires a new preview after an occurrence changes and retains the future draft', async ({
  page,
  system,
}) => {
  const user = await login(
      page,
      system.url,
      'recurrence-conflict@example.test',
    ),
    w = user.personalWorkspaceId,
    p = '/api/workspaces/' + w;
  await page.goto(system.url + route(w));
  await draft(page, 'Samtidig rytm');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  await page
    .getByRole('article', { name: 'Samtidig rytm' })
    .getByRole('button', { name: 'Stoppa framtida tillfällen' })
    .click();
  await page.getByLabel('Ändra från och med').fill('2090-01-01');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  const row = (await (await page.request.get(system.url + p + '/tasks')).json())
    .tasks[0];
  await command(page, system.url, p + '/tasks/' + row.id + '/edit', {
    ...row,
    expectedVersion: row.version,
    title: 'Mitt undantag',
  });
  await page.getByRole('button', { name: 'Bekräfta stopp' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Förutsättningarna har ändrats',
  );
  await expect(page.getByLabel('Ändra från och med')).toHaveValue('2090-01-01');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await expect(
    page.getByText('1 tillfällen bevaras', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Bekräfta stopp' }).click();
  const after = (
    await (await page.request.get(system.url + p + '/tasks')).json()
  ).tasks;
  expect(after.find((t: { id: string }) => t.id === row.id)).toMatchObject({
    title: 'Mitt undantag',
    archived: false,
  });
});
test('shares group series, blocks removed assignment choices and clears a revoked draft', async ({
  page,
  browser,
  system,
}) => {
  const context = await browser.newContext(),
    member = await context.newPage();
  try {
    await login(page, system.url, 'seriesowner@example.test');
    const b = await login(member, system.url, 'seriesmember@example.test');
    const group = await command(page, system.url, '/api/groups', {
      name: 'Vännernas rytm',
    });
    const invite = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'seriesmember@example.test' },
    );
    await command(
      member,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const w = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
    await page.goto(system.url + route(w));
    await draft(page, 'Vår rytm');
    await page
      .getByRole('button', { name: 'Förhandsgranska', exact: true })
      .click();
    await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
    await member.goto(system.url + route(w));
    await expect(
      member.getByRole('article', { name: 'Vår rytm' }),
    ).toBeVisible();
    await member
      .getByRole('button', { name: 'Ändra framtida tillfällen' })
      .click();
    await member.getByLabel('Seriens namn').fill('Medlemmens utkast');
    await draft(page, 'Nytt med aktuellt val');
    await page.getByLabel('Ansvarig', { exact: true }).selectOption(b.id);
    await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/members/' + b.id,
      {},
      'DELETE',
    );
    const read = page.waitForResponse('**/everyday/view');
    await page.evaluate(() => {
      dispatchEvent(new Event('offline'));
      dispatchEvent(new Event('online'));
    });
    await read;
    await expect(page.getByLabel('Ansvarig', { exact: true })).toHaveValue(
      b.id,
    );
    await expect(page.getByLabel('Ansvarig', { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await page
      .getByRole('button', { name: 'Förhandsgranska', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Förhandsgranskning' }),
    ).toHaveCount(0);
    await page.getByLabel('Ansvarig', { exact: true }).selectOption('');
    await page
      .getByRole('button', { name: 'Förhandsgranska', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Förhandsgranskning' }),
    ).toBeVisible();
    await member.evaluate(() => {
      dispatchEvent(new Event('offline'));
      dispatchEvent(new Event('online'));
    });
    await expect(member.getByLabel('Seriens namn')).toHaveCount(0);
    await expect(member.getByText('Vår rytm', { exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
});
test('ignores a late private save after changing workspace', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'series-scope@example.test'),
    w = user.personalWorkspaceId;
  const group = await command(page, system.url, '/api/groups', {
      name: 'Annan rytm',
    }),
    next = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
  await page.goto(system.url + route(w));
  await draft(page, 'Privat sparning');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  let release!: () => void, arrived!: () => void, delivered!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    ready = new Promise<void>((r) => (arrived = r)),
    done = new Promise<void>((r) => (delivered = r));
  await page.route('**/api/workspaces/' + w + '/recurrence', async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    const response = await r.fetch();
    arrived();
    await gate;
    await r.fulfill({ response }).catch(() => {});
    delivered();
  });
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  await ready;
  await page.evaluate((next) => {
    history.pushState({}, '', next);
    dispatchEvent(new PopStateEvent('popstate'));
  }, route(next));
  await draft(page, 'Gruppens utkast');
  let staleReads = 0;
  await page.route('**/api/workspaces/' + w + '/recurrence', async (r) => {
    staleReads++;
    await r.continue();
  });
  release();
  await done;
  await page.waitForTimeout(100);
  await expect(page).toHaveURL(system.url + route(next));
  await expect(page.getByLabel('Seriens namn')).toHaveValue('Gruppens utkast');
  expect(staleReads).toBe(0);
});

test('returns keyboard focus to the new-series button after cancelling a draft', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'series-focus@example.test');
  await page.goto(system.url + route(user.personalWorkspaceId));
  const button = page.getByRole('button', { name: 'Ny serie', exact: true });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Seriens namn')).toBeFocused();
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await expect(button).toBeFocused();
});

test('reuses an unchanged create after response loss and re-preview', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'series-retry@example.test'),
    w = user.personalWorkspaceId;
  await page.goto(system.url + route(w));
  await draft(page, 'En enda serie');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  let fail = true;
  await page.route('**/api/workspaces/' + w + '/recurrence', async (r) => {
    if (r.request().method() === 'POST' && fail) {
      fail = false;
      await r.fetch();
      await r.abort('failed');
    } else await r.continue();
  });
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  await expect(
    page.getByRole('button', { name: 'Ny serie', exact: true }),
  ).toBeVisible();
  expect(
    (
      await (
        await page.request.get(
          system.url + '/api/workspaces/' + w + '/recurrence',
        )
      ).json()
    ).series,
  ).toHaveLength(1);
  expect(
    (
      await (
        await page.request.get(system.url + '/api/workspaces/' + w + '/tasks')
      ).json()
    ).tasks,
  ).toHaveLength(3);
});

test('shows creation from a filtered series and uses the active timed date for the horizon', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'series-filter@example.test'),
    w = user.personalWorkspaceId;
  await page.goto(system.url + route(w));
  await draft(page, 'Ursprunget');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  await expect(page.getByRole('article', { name: 'Ursprunget' })).toBeVisible();
  const first = (
    await (
      await page.request.get(
        system.url + '/api/workspaces/' + w + '/recurrence',
      )
    ).json()
  ).series[0];
  await page.goto(system.url + route(w) + '?series=' + first.id);
  await draft(page, 'Tidig tidsatt serie', '2090-10-01', '2090-10-02');
  await page.getByLabel('Innehåll', { exact: true }).selectOption('event');
  await page.getByLabel('Typ av tid').selectOption('timed');
  await page.getByLabel('Starttid', { exact: true }).fill('2090-02-01T10:00');
  await page.getByLabel('Upprepa till och med').fill('2090-02-02');
  await page
    .getByRole('button', { name: 'Förhandsgranska', exact: true })
    .click();
  await expect(
    page.getByText('2 nya tillfällen', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Skapa tillfällen' }).click();
  const card = page.getByRole('article', {
    name: 'Tidig tidsatt serie',
    exact: true,
  });
  await expect(card).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Tidig tidsatt serie');
  await card
    .getByRole('button', { name: 'Stoppa framtida tillfällen' })
    .click();
  await expect(
    page.getByRole('heading', {
      name: 'Stoppa framtida tillfällen · Tidig tidsatt serie',
    }),
  ).toBeVisible();
});

test('shared chore has one owner and a calendar checkbox per occasion across day, week and month', async ({
  page,
  browser,
  system,
}) => {
  const u = await login(page, system.url, 'household@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Hemma',
  });
  const guest = await browser.newPage();
  try {
    await login(guest, system.url, 'partner@example.test');
    const invite = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'partner@example.test' },
    );
    await command(
      guest,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const w = (
      await (await page.request.get(system.url + '/api/overview')).json()
    ).workspaces.find((x: { kind: string }) => x.kind === 'group').id;
    const web = system.url + '/workspaces/' + w,
      first = '2090-01-03';
    const calendar = (date: string, mode: string) =>
      page.goto(web + '/calendar?date=' + date + '&view=' + mode);
    await calendar(first, 'day');
    await page
      .getByRole('link', { name: 'Ny återkommande syssla' })
      .click({ timeout: 5000 });
    await expect(page.getByLabel('Ansvarig', { exact: true })).toHaveValue(
      u.id,
    );
    await expect(
      page.getByLabel('Första tillfället', { exact: true }),
    ).toHaveValue(first);
    await expect(page.getByLabel('Upprepning', { exact: true })).toHaveValue(
      'weekly',
    );
    await page.getByLabel('Seriens namn').fill('Dammsuga vardagsrummet');
    await page.getByLabel('Upprepa till och med').fill('2090-01-10');
    await page
      .getByRole('button', { name: 'Förhandsgranska', exact: true })
      .click();
    await expect(
      page.getByText('2 nya tillfällen', { exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Skapa tillfällen', exact: true })
      .click();
    const card = page.getByRole('article', { name: 'Dammsuga vardagsrummet' });
    await expect(card).toContainText('household');
    await card.getByRole('link', { name: 'Visa i kalendern' }).click();
    const box = (date: string) =>
      page.getByRole('checkbox', {
        name: 'Dammsuga vardagsrummet · household · ' + date,
      });
    await expect(box(first)).not.toBeChecked();
    await page.route(
      '**/tasks/*/edit',
      (route) => route.fulfill({ status: 409, json: { code: 'CONFLICT' } }),
      { times: 1 },
    );
    await box(first).click();
    await expect(page.getByRole('alert')).toContainText(
      'Ändringen kunde inte bekräftas',
    );
    await expect(box(first)).not.toBeChecked();
    await box(first).click();
    await expect(box(first)).toBeChecked();
    await expect(box(first)).toBeEnabled();
    await guest.goto(web + '/calendar?date=' + first + '&view=day');
    await expect(
      guest.getByRole('checkbox', {
        name: 'Dammsuga vardagsrummet · household · ' + first,
      }),
    ).toBeChecked();
    await calendar('2090-01-10', 'week');
    await expect(box('2090-01-10')).not.toBeChecked();
    const checkbox = box('2090-01-10');
    const title = page.getByRole('link', {
      name: 'Uppgift: Dammsuga vardagsrummet',
      exact: true,
    });
    const taskRect = await title.boundingBox(),
      checkRect = await checkbox.boundingBox();
    if ((page.viewportSize()?.width ?? 0) >= 1050) {
      // A narrow seven-day column needs the full line for a chore name.
      expect(taskRect!.x).toBeLessThanOrEqual(checkRect!.x + 1);
    }
    await checkbox.press('Space');
    await expect(checkbox).toBeChecked();
    // The calendar can repaint before all dependent views finish refreshing.
    await expect(checkbox).toBeEnabled();
    await checkbox.press('Space');
    await expect(checkbox).not.toBeChecked();
    await expect(checkbox).toBeEnabled();
    await calendar(first, 'month');
    await expect(box(first)).toBeChecked();
    await expect(box('2090-01-10')).not.toBeChecked();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await box(first).click();
    await expect(box(first)).not.toBeChecked();
    await expect(box(first)).toBeEnabled();
    const tasks = (
      await (
        await page.request.get(system.url + '/api/workspaces/' + w + '/tasks')
      ).json()
    ).tasks;
    expect(tasks).toHaveLength(2);
    for (const task of tasks)
      expect(task).toMatchObject({
        status: 'planned',
        assigneeId: u.id,
        title: 'Dammsuga vardagsrummet',
      });
    await page.goto(
      system.url +
        '/workspaces/' +
        u.personalWorkspaceId +
        '/calendar?date=' +
        first +
        '&view=day',
    );
    await expect(
      page.getByRole('link', { name: 'Ny återkommande syssla' }),
    ).toBeVisible();
    await expect(box(first)).toHaveCount(0);
  } finally {
    await guest.close();
  }
});
