import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
const week = '2026-12-14';
const route = (w: string, date = week) => '/workspaces/' + w + '/week/' + date;
const apiWeek = (w: string, date = week) =>
  '/api/workspaces/' + w + '/weekly/' + date;
const blank = {
  expectedVersion: 0,
  reflection: '',
  focus: '',
  recovery: '',
  priorities: [],
};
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
  return (await (await page.request.get(base + '/api/session')).json()).user;
}
async function open(page: Page, base: string, w: string, date = week) {
  await page.goto(base + route(w, date));
  await expect(
    page.getByRole('heading', { name: 'Veckoplanering', exact: true }),
  ).toBeVisible();
}
async function newDraft(page: Page, focus: string) {
  await page
    .getByRole('button', { name: 'Skapa veckoplan', exact: true })
    .click();
  await page.getByLabel('Veckans riktning', { exact: true }).fill(focus);
}
async function reviewDraft(page: Page) {
  await page
    .getByRole('button', { name: 'Reflektera över veckan', exact: true })
    .click();
  await page
    .getByLabel('Det tar jag med mig', { exact: true })
    .fill('Mer plats för vila');
  await page
    .getByLabel('Nästa steg', { exact: true })
    .fill('Behålla den lugna kvällen');
  await page
    .getByRole('button', { name: 'Förhandsgranska reflektion', exact: true })
    .click();
  await expect(
    page.getByRole('heading', {
      name: 'Förhandsgranskning av veckoreflektion',
      exact: true,
    }),
  ).toBeFocused();
}
test('preserves endpoint offsets and source-zone times in the week, preview and history', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-offsets@example.test'),
    w = user.personalWorkspaceId,
    date = '2026-10-19';
  await command(page, system.url, apiWeek(w, date), {
    ...blank,
    focus: 'Omställningsveckan',
  });
  for (const [title, localStart, timeZone, disambiguation] of [
    ['Omställningssamtal', '2026-10-25T02:45', 'Europe/Stockholm', 'earlier'],
    ['Samtal i New York', '2026-10-25T10:00', 'America/New_York', 'reject'],
  ])
    await command(
      page,
      system.url,
      '/api/workspaces/' + w + '/calendar/events',
      {
        title,
        localStart,
        timeZone,
        disambiguation,
        durationMinutes: 30,
        kind: 'timed',
        description: '',
        location: '',
        category: 'activity',
        participantIds: [],
      },
    );
  await open(page, system.url, w, date);
  const checkTimes = async (count: number) => {
    const schedules = page.getByRole('region', {
      name: 'Veckans kalender',
      exact: true,
    });
    await expect(schedules).toHaveCount(count);
    for (const schedule of await schedules.all()) {
      const rollback = schedule
        .getByRole('listitem')
        .filter({ hasText: 'Omställningssamtal' });
      await expect(rollback).toContainText('2026-10-25 02:45 UTC+02:00');
      await expect(rollback).toContainText('2026-10-25 02:15 UTC+01:00');
      const source = schedule
        .getByRole('listitem')
        .filter({ hasText: 'Samtal i New York' });
      await expect(source).toContainText('2026-10-25 15:00 UTC+01:00');
      await expect(source).toContainText('2026-10-25 10:00');
      await expect(source).toContainText('America/New_York');
    }
  };
  await checkTimes(1);
  await reviewDraft(page);
  await checkTimes(2);
  await page
    .getByRole('button', { name: 'Spara veckoreflektion', exact: true })
    .click();
  const history = page.getByRole('article', {
    name: 'Veckoreflektion 1',
    exact: true,
  });
  await history.getByText('Visa sparat underlag', { exact: true }).click();
  await checkTimes(2);
  await page.reload();
  await page
    .getByRole('article', { name: 'Veckoreflektion 1', exact: true })
    .getByText('Visa sparat underlag', { exact: true })
    .click();
  await checkTimes(2);
});

test('reads live annual direction and saved weekly history with an older browser zone database', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-new-zone@example.test'),
    w = user.personalWorkspaceId;
  const annual = {
    timeZone: 'America/Coyhaique',
    vision: '',
    theme: 'Riktning i ny tidszon',
    priorities: '',
    more: '',
    less: '',
    quarters: [1, 2, 3, 4].map((quarter) => ({
      quarter,
      theme: '',
      priorities: '',
    })),
  };
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/plans/2026',
    annual,
  );
  await command(page, system.url, apiWeek(w), {
    ...blank,
    focus: 'Veckan går att läsa',
  });
  const notes = { conclusion: 'Historik med ny tidszon', nextSteps: '' };
  const preview = await command(
    page,
    system.url,
    apiWeek(w) + '/review-preview',
    notes,
  );
  await command(page, system.url, apiWeek(w) + '/reviews', {
    ...notes,
    requestId: crypto.randomUUID(),
    expectedContext: preview.expectedContext,
  });
  await page.addInitScript(() => {
    const Original = Intl.DateTimeFormat;
    Intl.DateTimeFormat = new Proxy(Original, {
      construct(target, args) {
        if (args[1]?.timeZone === 'America/Coyhaique')
          throw new RangeError('Simulated older browser timezone database');
        return Reflect.construct(target, args);
      },
    });
  });
  await open(page, system.url, w);
  await expect(
    page.getByText('Veckan går att läsa', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText('Riktning i ny tidszon', { exact: true }).first(),
  ).toBeVisible();
  const record = page.getByRole('article', {
    name: 'Veckoreflektion 1',
    exact: true,
  });
  await record.getByText('Visa sparat underlag', { exact: true }).click();
  await expect(
    record.getByText('Riktning i ny tidszon', { exact: true }),
  ).toBeVisible();
  await command(page, system.url, '/api/workspaces/' + w + '/plans/2026/edit', {
    ...annual,
    expectedVersion: 1,
    timeZone: 'UTC',
    theme: 'Senare årsplan',
  });
  await page.reload();
  await expect(page.getByText('Senare årsplan', { exact: true })).toBeVisible();
  await page
    .getByRole('article', { name: 'Veckoreflektion 1', exact: true })
    .getByText('Visa sparat underlag', { exact: true })
    .click();
  await expect(
    page
      .getByRole('article', { name: 'Veckoreflektion 1', exact: true })
      .getByText('Riktning i ny tidszon', { exact: true }),
  ).toBeVisible();
});
test('plans a private week, reorders priorities, records recovery and preserves an explicit review', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'weekly@example.test'),
    w = user.personalWorkspaceId;
  const area = await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/compass',
    { kind: 'area', title: 'Hälsa' },
  );
  await open(page, system.url, w);
  await expect(
    page.getByText('Du kan planera veckan utan att fylla kalendern.', {
      exact: true,
    }),
  ).toBeVisible();
  await newDraft(page, 'En lugnare vecka');
  await page
    .getByLabel('Tankar från förra veckan', { exact: true })
    .fill('Det fanns tid att prata');
  await page
    .getByLabel('Utrymme för återhämtning', { exact: true })
    .fill('En ledig kväll');
  await page
    .getByRole('button', { name: 'Lägg till prioritering', exact: true })
    .click();
  const first = page.getByRole('group', {
    name: 'Prioritering 1',
    exact: true,
  });
  await first.getByLabel('Rubrik', { exact: true }).fill('Promenad med en vän');
  await first
    .getByLabel('Varför det är viktigt', { exact: true })
    .fill('Kontakt och rörelse');
  await first.getByText('Kopplingar', { exact: true }).click();
  await first.getByLabel('Livsområde', { exact: true }).selectOption(area.id);
  await page
    .getByRole('button', { name: 'Lägg till prioritering', exact: true })
    .click();
  const second = page.getByRole('group', {
    name: 'Prioritering 2',
    exact: true,
  });
  await second.getByLabel('Rubrik', { exact: true }).fill('Läsa en bok');
  await second.getByRole('button', { name: 'Flytta upp', exact: true }).click();
  await expect(
    page
      .getByRole('group', { name: 'Prioritering 1', exact: true })
      .getByLabel('Rubrik', { exact: true }),
  ).toHaveValue('Läsa en bok');
  await page
    .getByRole('button', { name: 'Spara veckoplan', exact: true })
    .click();
  await expect(
    page.getByRole('article', { name: 'Promenad med en vän', exact: true }),
  ).toContainText('Hälsa');
  await expect(page.getByText('En ledig kväll', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Öppna veckans kalender', exact: true }),
  ).toHaveAttribute(
    'href',
    '/workspaces/' + w + '/calendar?date=' + week + '&view=week',
  );
  await page
    .getByRole('button', { name: 'Skriv min reflektion', exact: true })
    .click();
  await page
    .getByLabel('Min reflektion', { exact: true })
    .fill('Vi fick tid tillsammans');
  await page
    .getByRole('button', { name: 'Spara min reflektion', exact: true })
    .click();
  await expect(
    page.getByText('Vi fick tid tillsammans', { exact: true }),
  ).toBeVisible();
  await reviewDraft(page);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    const path = info.outputPath('weekly-' + colorScheme + '.png');
    await page.screenshot({ path, fullPage: true });
    await info.attach(colorScheme, { path, contentType: 'image/png' });
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole('button', { name: 'Spara veckoreflektion', exact: true })
    .click();
  const history = page.getByRole('article', {
    name: 'Veckoreflektion 1',
    exact: true,
  });
  await expect(history).toContainText('Mer plats för vila');
  await history.getByText('Visa sparat underlag', { exact: true }).click();
  await expect(
    history.getByText('En lugnare vecka', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Redigera veckoplan', exact: true })
    .click();
  await page
    .getByLabel('Veckans riktning', { exact: true })
    .fill('En ändrad riktning');
  await page
    .getByRole('button', { name: 'Spara veckoplan', exact: true })
    .click();
  await expect(history).toContainText('En lugnare vecka');
  await expect(history).not.toContainText('En ändrad riktning');
});
test('normalizes date navigation across New Year and shows both annual directions with actual overlaps', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-year@example.test'),
    w = user.personalWorkspaceId;
  for (const year of [2026, 2027])
    await command(page, system.url, '/api/workspaces/' + w + '/plans/' + year, {
      timeZone: 'Europe/Stockholm',
      vision: '',
      theme: 'Riktning ' + year,
      priorities: '',
      more: '',
      less: '',
      quarters: [1, 2, 3, 4].map((quarter) => ({
        quarter,
        theme: `Tema ${year} kvartal ${quarter}`,
        priorities: '',
      })),
    });
  for (const [title, localStart] of [
    ['Första samtalet', '2027-01-01T10:00'],
    ['Andra samtalet', '2027-01-01T10:30'],
  ])
    await command(
      page,
      system.url,
      '/api/workspaces/' + w + '/calendar/events',
      {
        title,
        localStart,
        description: '',
        location: '',
        category: 'activity',
        participantIds: [],
        kind: 'timed',
        timeZone: 'Europe/Stockholm',
        durationMinutes: 60,
        disambiguation: 'reject',
      },
    );
  await open(page, system.url, w);
  await page
    .getByLabel('Välj ett datum i veckan', { exact: true })
    .fill('2027-01-03');
  await page.getByRole('button', { name: 'Visa vecka', exact: true }).click();
  await expect(page).toHaveURL(system.url + route(w, '2026-12-28'));
  await expect(page.getByText('Riktning 2026', { exact: true })).toBeVisible();
  await expect(page.getByText('Riktning 2027', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Tema 2026 kvartal 4', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Tema 2027 kvartal 1', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Tema 2026 kvartal 2', { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Tema 2027 kvartal 3', { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'Tider som överlappar', exact: true }),
  ).toContainText('Första samtalet');
  await expect(
    page.getByRole('region', { name: 'Tider som överlappar', exact: true }),
  ).toContainText('Andra samtalet');
  await page.getByRole('link', { name: 'Nästa vecka', exact: true }).click();
  await expect(page).toHaveURL(system.url + route(w, '2027-01-04'));
  await expect(page.getByText('Riktning 2026', { exact: true })).toHaveCount(0);
});
test('requires a new review preview after a scheduled task changes and retains the reflection draft', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-conflict@example.test'),
    w = user.personalWorkspaceId;
  await command(page, system.url, apiWeek(w), blank);
  const task = await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/tasks',
    { title: 'Före ändringen', plannedDate: week },
  );
  await open(page, system.url, w);
  await reviewDraft(page);
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/tasks/' + task.id + '/edit',
    { ...task, expectedVersion: task.version, title: 'Efter ändringen' },
  );
  await page
    .getByRole('button', { name: 'Spara veckoreflektion', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText(
    'Förutsättningarna har ändrats',
  );
  await expect(
    page.getByLabel('Det tar jag med mig', { exact: true }),
  ).toHaveValue('Mer plats för vila');
  await page
    .getByRole('button', { name: 'Förhandsgranska reflektion', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Spara veckoreflektion', exact: true })
    .click();
  await expect(
    page.getByRole('article', { name: 'Veckoreflektion 1', exact: true }),
  ).toContainText('Efter ändringen');
});
test('keeps a new week draft when an old week save finishes late', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-late@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await newDraft(page, 'Gamla veckan');
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const arrived = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route('**' + apiWeek(w), async (request) => {
    if (request.request().method() !== 'POST') return request.continue();
    const response = await request.fetch();
    started();
    await gate;
    await request.fulfill({ response }).catch(() => {});
  });
  await page
    .getByRole('button', { name: 'Spara veckoplan', exact: true })
    .click();
  await arrived;
  try {
    await page.getByRole('link', { name: 'Nästa vecka', exact: true }).click();
    await expect(page).toHaveURL(system.url + route(w, '2026-12-21'));
    await newDraft(page, 'Nyare utkast');
  } finally {
    release();
  }
  await page.unrouteAll({ behavior: 'wait' });
  await expect(
    page.getByLabel('Veckans riktning', { exact: true }),
  ).toHaveValue('Nyare utkast');
  await expect(page).toHaveURL(system.url + route(w, '2026-12-21'));
});
test('reconciles a confirmed save after same-week cancel without replacing a newly opened draft', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-cancel@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await newDraft(page, 'Bekräftad riktning');
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const arrived = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route('**' + apiWeek(w), async (request) => {
    if (request.request().method() !== 'POST') return request.continue();
    const response = await request.fetch();
    started();
    await gate;
    await request.fulfill({ response });
  });
  await page
    .getByRole('button', { name: 'Spara veckoplan', exact: true })
    .click();
  await arrived;
  try {
    await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
    await newDraft(page, 'Nyare utkast');
  } finally {
    release();
  }
  await page.unrouteAll({ behavior: 'wait' });
  await expect(
    page.getByLabel('Veckans riktning', { exact: true }),
  ).toHaveValue('Nyare utkast');
  await expect(
    page.getByText('Bekräftad riktning', { exact: true }),
  ).toBeVisible();
});
test('does not duplicate a review after a lost response and unchanged re-preview', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-retry@example.test'),
    w = user.personalWorkspaceId;
  await command(page, system.url, apiWeek(w), blank);
  await open(page, system.url, w);
  await reviewDraft(page);
  let first = true;
  await page.route('**' + apiWeek(w) + '/reviews', async (request) => {
    if (first && request.request().method() === 'POST') {
      first = false;
      await request.fetch();
      await request.abort('failed');
    } else await request.continue();
  });
  await page
    .getByRole('button', { name: 'Spara veckoreflektion', exact: true })
    .click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page
    .getByRole('button', { name: 'Förhandsgranska reflektion', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Spara veckoreflektion', exact: true })
    .click();
  await expect(
    page.getByRole('article', { name: 'Veckoreflektion 1', exact: true }),
  ).toBeVisible();
  expect(
    (
      await (
        await page.request.get(system.url + apiWeek(w) + '/reviews')
      ).json()
    ).reviews,
  ).toHaveLength(1);
});
test('requires a valid sign-in return path and hides private weeks from another account', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-private@example.test'),
    w = user.personalWorkspaceId;
  await command(page, system.url, apiWeek(w), {
    ...blank,
    focus: 'Privat veckoriktning',
  });
  await page.context().clearCookies();
  await page.goto(system.url + route(w));
  await expect(
    page.getByRole('link', { name: 'Logga in eller skapa konto', exact: true }),
  ).toHaveAttribute(
    'href',
    '/account?returnTo=' + encodeURIComponent(route(w)),
  );
  await login(page, system.url, 'weekly-outsider@example.test');
  await page.goto(system.url + route(w));
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(
    page.getByText('Privat veckoriktning', { exact: true }),
  ).toHaveCount(0);
});
for (const denial of ['reconnect', 'navigate', 'history'] as const)
  test(`supports group collaboration and clears a revoked draft via ${denial}`, async ({
    page,
    browser,
    system,
  }) => {
    const context = await browser.newContext(),
      member = await context.newPage();
    try {
      const owner = await login(page, system.url, 'weekly-owner@example.test');
      const b = await login(member, system.url, 'weekly-member@example.test');
      const group = await command(page, system.url, '/api/groups', {
        name: 'Vännernas vecka',
      });
      const invitation = await command(
        page,
        system.url,
        '/api/groups/' + group.id + '/invitations',
        { email: 'weekly-member@example.test' },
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
      await command(page, system.url, apiWeek(owner.personalWorkspaceId), {
        ...blank,
        focus: 'Privat ägarriktning',
      });
      await open(page, system.url, w);
      await newDraft(page, 'Gemensam riktning');
      await page
        .getByRole('button', { name: 'Spara veckoplan', exact: true })
        .click();
      await open(member, system.url, w);
      await expect(
        member.getByText('Gemensam riktning', { exact: true }),
      ).toBeVisible();
      await expect(
        member.getByText('Privat ägarriktning', { exact: true }),
      ).toHaveCount(0);
      await member
        .getByRole('button', { name: 'Skriv min reflektion', exact: true })
        .click();
      await member
        .getByLabel('Min reflektion', { exact: true })
        .fill('Medlemmens egna ord');
      await member
        .getByRole('button', { name: 'Spara min reflektion', exact: true })
        .click();
      await page.reload();
      await expect(
        page.getByText('Medlemmens egna ord', { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', {
          name: 'Redigera min reflektion',
          exact: true,
        }),
      ).toHaveCount(0);
      await member
        .getByRole('button', { name: 'Redigera veckoplan', exact: true })
        .click();
      await member
        .getByLabel('Veckans riktning', { exact: true })
        .fill('Medlemmens utkast');
      await command(
        page,
        system.url,
        '/api/groups/' + group.id + '/members/' + b.id,
        {},
        'DELETE',
      );
      if (denial === 'reconnect') {
        await member.evaluate(() => {
          dispatchEvent(new Event('offline'));
          dispatchEvent(new Event('online'));
        });
      } else {
        if (denial === 'history')
          await member.route('**/weekly/2026-12-21', (route) =>
            route.fulfill({
              status: 503,
              contentType: 'application/json',
              body: JSON.stringify({ code: 'UNAVAILABLE' }),
            }),
          );
        await member
          .getByRole('link', { name: 'Nästa vecka', exact: true })
          .click();
      }
      await expect(
        member.getByText('Vännernas vecka', { exact: true }),
      ).toHaveCount(0);
      await expect(member.getByRole('alert')).toBeVisible();
      await expect(
        member.getByLabel('Veckans riktning', { exact: true }),
      ).toHaveCount(0);
      await expect(
        member.getByText('Medlemmens egna ord', { exact: true }),
      ).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

test('supports keyboard creation, priority reordering and cancel focus', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'weekly-keyboard@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await page
    .getByRole('button', { name: 'Skapa veckoplan', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByLabel('Tankar från förra veckan', { exact: true }),
  ).toBeFocused();
  await page
    .getByLabel('Veckans riktning', { exact: true })
    .fill('En tydlig vecka');
  for (const title of ['Promenera', 'Läsa']) {
    await page
      .getByRole('button', { name: 'Lägg till prioritering', exact: true })
      .focus();
    await page.keyboard.press('Enter');
    const titleField = page.getByLabel('Rubrik', { exact: true }).last();
    await expect(titleField).toBeFocused();
    await page.keyboard.type(title);
  }
  await page
    .getByRole('group', { name: 'Prioritering 2', exact: true })
    .getByRole('button', { name: 'Flytta upp', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await expect(
    page
      .getByRole('group', { name: 'Prioritering 1', exact: true })
      .getByLabel('Rubrik', { exact: true }),
  ).toBeFocused();
  await page
    .getByRole('button', { name: 'Spara veckoplan', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Redigera veckoplan', exact: true }),
  ).toBeFocused();
  await page.screenshot({
    path: info.outputPath('weekly-plan.png'),
    fullPage: true,
  });
  await page.keyboard.press('Enter');
  await expect(
    page.getByLabel('Tankar från förra veckan', { exact: true }),
  ).toBeFocused();
  await page.getByRole('button', { name: 'Avbryt', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Redigera veckoplan', exact: true }),
  ).toBeFocused();
});
test('retains a draft through a read error and requires correction of a newly unavailable link', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'weekly-choices@example.test'),
    w = user.personalWorkspaceId;
  const area = await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/compass',
    { kind: 'area', title: 'Eget område' },
  );
  await open(page, system.url, w);
  await newDraft(page, 'Behåll mitt utkast');
  await page
    .getByRole('button', { name: 'Lägg till prioritering', exact: true })
    .click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Eget val');
  await page.getByText('Kopplingar', { exact: true }).click();
  await page.getByLabel('Livsområde', { exact: true }).selectOption(area.id);
  let failRead = true;
  await page.route('**' + apiWeek(w), async (request) => {
    if (failRead && request.request().method() === 'GET') {
      failRead = false;
      await request.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'UNAVAILABLE' }),
      });
    } else await request.continue();
  });
  await page.evaluate(() => {
    dispatchEvent(new Event('offline'));
    dispatchEvent(new Event('online'));
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(
    page.getByLabel('Veckans riktning', { exact: true }),
  ).not.toBeVisible();
  await page.getByRole('button', { name: 'Försök igen', exact: true }).click();
  await expect(
    page.getByLabel('Veckans riktning', { exact: true }),
  ).toHaveValue('Behåll mitt utkast');
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/compass/' + area.id,
    { ...area, archived: true, expectedVersion: area.version },
  );
  const refreshed = page.waitForResponse(
    (response) =>
      response.url() === system.url + apiWeek(w) &&
      response.request().method() === 'GET',
  );
  await page.evaluate(() => {
    dispatchEvent(new Event('offline'));
    dispatchEvent(new Event('online'));
  });
  await refreshed;
  await expect(page.getByLabel('Livsområde', { exact: true })).toHaveValue(
    area.id,
  );
  await expect(page.getByLabel('Livsområde', { exact: true })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(page.getByLabel('Rubrik', { exact: true })).toHaveValue(
    'Eget val',
  );
  await page
    .getByRole('button', { name: 'Spara veckoplan', exact: true })
    .click();
  expect(
    (await (await page.request.get(system.url + apiWeek(w))).json()).plan,
  ).toBeNull();
  await page.getByLabel('Livsområde', { exact: true }).selectOption('');
  await page
    .getByRole('button', { name: 'Spara veckoplan', exact: true })
    .click();
  await expect(
    page.getByRole('article', { name: 'Eget val', exact: true }),
  ).toBeVisible();
});

test('does not steal focus from a later field when an added priority focus callback arrives late', async ({
  page,
  system,
}) => {
  const user = await login(
    page,
    system.url,
    'weekly-priority-focus@example.test',
  );
  await open(page, system.url, user.personalWorkspaceId);
  await newDraft(page, 'Fokus i rätt fält');
  await page.evaluate(() => {
    const original = requestAnimationFrame.bind(window),
      held: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (callback) => {
      held.push(callback);
      return held.length;
    };
    Object.defineProperty(window, 'releasePriorityFocus', {
      configurable: true,
      value: () =>
        new Promise<void>((resolve) => {
          window.requestAnimationFrame = original;
          for (const callback of held) original(callback);
          original(() => resolve());
        }),
    });
  });
  await page
    .getByRole('button', { name: 'Lägg till prioritering', exact: true })
    .click();
  const priority = page.getByRole('group', {
    name: 'Prioritering 1',
    exact: true,
  });
  await priority.getByLabel('Rubrik', { exact: true }).fill('Rubriken');
  const why = priority.getByLabel('Varför det är viktigt', { exact: true });
  await why.fill('Motivering');
  await page.evaluate(() =>
    (
      window as unknown as { releasePriorityFocus: () => Promise<void> }
    ).releasePriorityFocus(),
  );
  await expect(why).toBeFocused();
  await page.keyboard.type(' fortsätter');
  await expect(why).toHaveValue('Motivering fortsätter');
  await expect(priority.getByLabel('Rubrik', { exact: true })).toHaveValue(
    'Rubriken',
  );
});
for (const action of ['move', 'remove'] as const)
  test(`keeps a later field focused after a delayed priority ${action}`, async ({
    page,
    system,
  }) => {
    const user = await login(
      page,
      system.url,
      'weekly-focus-' + action + '@example.test',
    );
    await open(page, system.url, user.personalWorkspaceId);
    await newDraft(page, 'Låt fokus stanna');
    for (const n of [1, 2]) {
      await page
        .getByRole('button', { name: 'Lägg till prioritering', exact: true })
        .click();
      const title = page
        .getByRole('group', { name: 'Prioritering ' + n, exact: true })
        .getByLabel('Rubrik', { exact: true });
      await expect(title).toBeFocused();
      await title.fill('Prioritet ' + n);
    }
    await page.evaluate(() => {
      const original = requestAnimationFrame.bind(window),
        held: FrameRequestCallback[] = [];
      window.requestAnimationFrame = (callback) => {
        held.push(callback);
        return held.length;
      };
      Object.defineProperty(window, 'releasePriorityFocus', {
        configurable: true,
        value: () =>
          new Promise<void>((resolve) => {
            window.requestAnimationFrame = original;
            for (const callback of held) original(callback);
            original(() => resolve());
          }),
      });
    });
    if (action === 'move')
      await page
        .getByRole('group', { name: 'Prioritering 2', exact: true })
        .getByRole('button', { name: 'Flytta upp', exact: true })
        .click();
    else
      await page
        .getByRole('group', { name: 'Prioritering 1', exact: true })
        .getByRole('button', { name: 'Ta bort prioritering', exact: true })
        .click();
    const why = page
      .getByRole('group', { name: 'Prioritering 1', exact: true })
      .getByLabel('Varför det är viktigt', { exact: true });
    await why.fill('Mitt nästa fält');
    await page.evaluate(() =>
      (
        window as unknown as { releasePriorityFocus: () => Promise<void> }
      ).releasePriorityFocus(),
    );
    await expect(why).toBeFocused();
  });

test('guided week shares progress and assignments but keeps personal check-ins out of the group', async ({
  page,
  browser,
  system,
}, info) => {
  const second = await browser.newContext();
  try {
    const b = await second.newPage();
    const a = await login(page, system.url, 'guide-owner@example.test');
    const member = await login(b, system.url, 'guide-partner@example.test');
    const group = await command(page, system.url, '/api/groups', {
      name: 'Hemma',
    });
    const invite = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'guide-partner@example.test' },
    );
    await command(
      b,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const id = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
    const btn = (p: Page, name: string) =>
      p.getByRole('button', { name, exact: true });
    const panel = (p: Page) =>
      p.getByRole('region', { name: 'Vår veckostund', exact: true });
    await command(page, system.url, apiWeek(a.personalWorkspaceId), {
      ...blank,
      reflection: 'En egen tanke',
    });
    await command(page, system.url, '/api/workspaces/' + id + '/tasks', {
      title: 'Hämta paket',
      plannedDate: week,
      status: 'planned',
      description: 'Efter jobbet',
    });
    await open(page, system.url, a.personalWorkspaceId);
    await expect(page.getByText('En egen tanke')).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
    await open(page, system.url, id);
    await expect(btn(page, 'Starta veckostunden')).toBeVisible();
    await btn(page, 'Starta veckostunden').press('Enter');
    await expect(
      panel(page).getByRole('heading', { name: 'Incheckning' }),
    ).toBeFocused();
    await expect(
      panel(page).getByRole('link', { name: 'Öppna min privata vecka' }),
    ).toHaveAttribute('href', route(a.personalWorkspaceId));
    await expect(page.getByText('En egen tanke')).toHaveCount(0);
    await btn(page, 'Skriv min reflektion').click();
    await page
      .getByLabel('Min reflektion', { exact: true })
      .fill('Vi behöver en lugn kväll');
    await btn(page, 'Spara min reflektion').click();
    await expect(btn(page, 'Redigera min reflektion')).toBeFocused();
    await expect(
      panel(page).getByText('Vi behöver en lugn kväll'),
    ).toBeVisible();
    await btn(page, 'Till kalendern').click();
    await expect(panel(page).getByText('Hämta paket')).toBeVisible();
    await btn(page, 'Pausa veckostunden').click();
    await expect(btn(page, 'Fortsätt veckostunden')).toBeFocused();
    await page.reload();
    await btn(page, 'Fortsätt veckostunden').click();
    await expect(panel(page).getByText('Hämta paket')).toBeVisible();
    await open(b, system.url, id);
    await btn(b, 'Fortsätt veckostunden').click();
    await expect(panel(b).getByText('Hämta paket')).toBeVisible();
    await btn(b, 'Föregående steg').click();
    await expect(panel(b).getByText('Vi behöver en lugn kväll')).toBeVisible();
    await expect(b.getByText('En egen tanke')).toHaveCount(0);
    await expect(btn(b, 'Redigera min reflektion')).toHaveCount(0);
    await btn(page, 'Till prioriteringar').click();
    await expect(panel(page).getByRole('alert')).toContainText(
      'Någon har bytt steg',
    );
    await btn(page, 'Visa gruppens steg').click();
    await expect(
      panel(page).getByText('Vi behöver en lugn kväll'),
    ).toBeVisible();
    await btn(page, 'Till kalendern').click();
    await btn(page, 'Till prioriteringar').click();
    await btn(page, 'Redigera veckoplan').click();
    await btn(page, 'Lägg till prioritering').click();
    await page.getByLabel('Rubrik', { exact: true }).fill('Middag tillsammans');
    await btn(page, 'Spara veckoplan').click();
    await expect(panel(page).getByText('Middag tillsammans')).toBeVisible();
    await expect(btn(page, 'Redigera veckoplan')).toBeFocused();
    await btn(page, 'Redigera veckoplan').click();
    await btn(page, 'Avbryt').click();
    await expect(btn(page, 'Redigera veckoplan')).toBeFocused();
    await btn(page, 'Till ansvar').click();
    const assignee = panel(page).getByLabel('Ansvarig för Hämta paket');
    await assignee.selectOption(member.id);
    await btn(page, 'Spara ansvar').click();
    await expect(panel(page).getByRole('status')).toContainText(
      'Ansvaret är sparat',
    );
    await expect(
      panel(page).getByRole('link', { name: 'Mat för veckan' }),
    ).toHaveAttribute('href', '/workspaces/' + id + '/food/week/' + week);
    await expect(
      panel(page).getByRole('link', { name: 'Inköpslista' }),
    ).toHaveAttribute('href', '/workspaces/' + id + '/food/shopping/' + week);
    expect(
      (await (await page.request.get(system.url + apiWeek(id))).json()).schedule
        .tasks,
    ).toMatchObject([
      {
        title: 'Hämta paket',
        description: 'Efter jobbet',
        assigneeId: member.id,
      },
    ]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await panel(page).screenshot({ path: info.outputPath('weekly-guide.png') });
    await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/members/' + member.id,
      {},
      'DELETE',
    );
    await b.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
    await expect(panel(b)).toHaveCount(0);
    await expect(b.getByText('Vi behöver en lugn kväll')).toHaveCount(0);
  } finally {
    await second.close();
  }
});

test('guided week recovers from a failed start and keeps each week separate', async ({
  page,
  system,
}) => {
  await login(page, system.url, 'retry-guide@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Hemma',
  });
  const id = (
    await (
      await page.request.get(system.url + '/api/groups/' + group.id)
    ).json()
  ).workspaceId;
  await open(page, system.url, id);
  await page.route(
    '**/guide',
    (route) => route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  const start = page.getByRole('button', { name: 'Starta veckostunden' });
  await start.click();
  await expect(page.getByRole('alert')).toContainText(
    'Det gick inte att spara',
  );
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/guide',
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  const sent = page.waitForRequest('**/guide');
  await start.click();
  await sent;
  try {
    await expect(
      page.getByRole('button', { name: 'Skapa veckoplan' }),
    ).toBeDisabled();
  } finally {
    release();
  }
  await expect(
    page.getByRole('heading', { name: 'Incheckning' }),
  ).toBeFocused();
  await page.getByRole('button', { name: 'Pausa veckostunden' }).click();
  await page.getByRole('link', { name: 'Nästa vecka', exact: true }).click();
  await expect(start).toBeVisible();
  await page
    .getByRole('link', { name: 'Föregående vecka', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Fortsätt veckostunden' }),
  ).toBeVisible();
});

test('guided week restores focus after save even if the frame runs before the editor closes', async ({
  page,
  system,
}) => {
  await login(page, system.url, 'guide-focus@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Hemma',
  });
  const id = (
    await (
      await page.request.get(system.url + '/api/groups/' + group.id)
    ).json()
  ).workspaceId;
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await open(page, system.url, id);
  await button('Starta veckostunden').click();
  await button('Till kalendern').click();
  await button('Till prioriteringar').click();
  await button('Redigera veckoplan').click();
  await page
    .getByLabel('Veckans riktning', { exact: true })
    .fill('En ledig dag');
  // Reproduce an early frame before React commits the replacement controls.
  await page.evaluate(() => {
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      if (!document.querySelector('textarea')) return original(callback);
      queueMicrotask(() => callback(performance.now()));
      return 0;
    };
  });
  await button('Spara veckoplan').click();
  await expect(page.getByText('En ledig dag', { exact: true })).toBeVisible();
  await expect(button('Redigera veckoplan')).toBeFocused();
});

async function newConversation(page: Page, base: string) {
  const member = await login(page, base, 'moment@example.test');
  const group = await command(page, base, '/api/groups', { name: 'Hemma' });
  const id = (
    await (await page.request.get(base + '/api/groups/' + group.id)).json()
  ).workspaceId as string;
  await open(page, base, id);
  const panel = page.getByRole('region', { name: 'Vår veckostund' });
  const button = (name: string) =>
    panel.getByRole('button', { name, exact: true });
  await button('Starta veckostunden').click();
  await expect(panel.getByLabel('Det vi behöver den här veckan')).toBeVisible();
  return { id, panel, button, member };
}

test('seven stages autosave agreed words, reuse dinners and groceries and retain a confirmed plan', async ({
  page,
  system,
}, info) => {
  test.setTimeout(60000);
  const { id, panel, button, member } = await newConversation(page, system.url);
  const food = '/api/workspaces/' + id + '/food';
  const recipe = await command(page, system.url, food + '/recipes', {
    id: crypto.randomUUID(),
    title: 'Tomatsoppa',
    description: '',
    source: '',
    prep: 10,
    cook: 15,
    servings: 2,
    categories: [],
    tags: [],
    ingredients: [
      {
        name: 'Tomater',
        quantity: '200',
        unit: 'g',
        category: 'Grönsaker',
        preparation: '',
        note: '',
        optional: false,
      },
    ],
    steps: ['Koka upp.'],
  });
  await command(page, system.url, food + '/weeks/2026-12-07', {
    date: '2026-12-07',
    action: 'recipe',
    recipeId: recipe.id,
    recipeVersion: 1,
    expected: null,
    servings: 2,
  });
  await panel.getByLabel('Det vi behöver den här veckan').fill('Lugn och ro');
  await expect(
    panel.getByText('Sparat för gruppen', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await button('Fortsätt veckostunden').click();
  await expect(panel.getByLabel('Det vi behöver den här veckan')).toHaveValue(
    'Lugn och ro',
  );
  await button('Till kalendern').click();
  await panel.getByLabel('Tid för varandra och familjen').fill('Bad på fredag');
  await button('Till prioriteringar').click();
  await panel.getByLabel('Något att se fram emot').fill('En ledig dag');
  await button('Till ansvar').click();
  await button('Till middagar').click();
  await button('Använd måndag 7 december').click();
  const monday = panel.getByRole('article', { name: 'måndag 14 december' });
  await expect(monday).toContainText('Tomatsoppa');
  await monday.getByRole('button', { name: 'Ändra middag' }).click();
  await monday.getByLabel('Portioner').fill('4');
  await button('Spara middag').click();
  await expect(monday).toContainText('4 portioner');
  await button('Till inköp').click();
  await expect(panel).toContainText('400 g');
  await button('Mer om Tomater').click();
  await button('Finns hemma').click();
  await expect(panel.getByRole('checkbox', { name: /Tomater/ })).toBeChecked();
  await button('Planera inköp').click();
  await panel.getByLabel('Vem handlar?').selectOption(member.id);
  await panel.getByLabel('Inköpsdatum').fill('2026-12-13');
  await button('Spara inköp').click();
  await expect(button('Ändra inköp')).toBeVisible();
  await button('Till vår plan').click();
  await expect(panel).toContainText('Bad på fredag');
  await expect(panel).toContainText('2026-12-13');
  await expect(panel).toContainText('Tomatsoppa');
  await expect(panel).toContainText('Finns hemma');
  await expect(panel).toContainText('Lugn och ro');
  await expect(panel).toContainText('En ledig dag');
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
  await panel.screenshot({ path: info.outputPath('agreement.png') });
  await command(page, system.url, food + '/shopping/' + week, {
    action: 'add',
    requestId: crypto.randomUUID(),
    item: { name: 'Smör', category: 'Kyl', quantity: null, unit: null },
  });
  await button('Bekräfta veckoplanen').click();
  await expect(panel.getByRole('alert')).toContainText('Veckan har ändrats');
  await button('Granska på nytt').click();
  await expect(panel).toContainText('Smör');
  await button('Bekräfta veckoplanen').click();
  await expect(panel).toContainText('Veckoplanen är bekräftad');
  await page.reload();
  await page.getByText('Bekräftade veckoplaner', { exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Bekräftade veckoplaner' }),
  ).toContainText('Bad på fredag');
  await open(page, system.url, id, '2026-12-21');
  await button('Starta veckostunden').click();
  await panel.getByText('Förra veckans plan', { exact: true }).click();
  await expect(panel).toContainText('En ledig dag');
});

test('seven stages retain newer typing during a slow save, recover offline and compare a conflict', async ({
  page,
  system,
}) => {
  const { id, panel, button } = await newConversation(page, system.url);
  const notes = panel.getByLabel('Det vi behöver den här veckan');
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route(
    '**/guide',
    async (r) => {
      await gate;
      await r.continue();
    },
    { times: 1 },
  );
  const request = page.waitForRequest('**/guide');
  await notes.fill('Först');
  await request;
  await notes.fill('Sedan');
  release();
  await expect(
    panel.getByText('Sparat för gruppen', { exact: true }),
  ).toBeVisible();
  await expect(notes).toHaveValue('Sedan');
  await page.context().setOffline(true);
  await notes.fill('Min formulering');
  await expect(panel).toContainText('Utan anslutning');
  await page.context().setOffline(false);
  await expect(
    panel.getByText('Sparat för gruppen', { exact: true }),
  ).toBeVisible();
  const version = (
    await (await page.request.get(system.url + apiWeek(id))).json()
  ).guide.version;
  await command(page, system.url, apiWeek(id) + '/guide', {
    step: 'checkin',
    expectedVersion: version,
    notes: { needs: 'Gemensamt förslag' },
  });
  await notes.fill('Eget förslag');
  await expect(panel.getByRole('alert')).toContainText('Gemensamt förslag');
  await expect(notes).toHaveValue('Eget förslag');
  await button('Behåll mitt förslag').click();
  await expect(
    panel.getByText('Sparat för gruppen', { exact: true }),
  ).toBeVisible();
  await button('Pausa veckostunden').click();
  await button('Fortsätt veckostunden').click();
  await expect(notes).toHaveValue('Eget förslag');
});

test('seven stages keep the newer shared position and show only its status on the group overview', async ({
  page,
  system,
}) => {
  const { id, panel, button } = await newConversation(page, system.url);
  const current = (
    await (
      await page.request.get(
        system.url + '/api/workspaces/' + id + '/weekly/context',
      )
    ).json()
  ).currentWeek;
  const path = apiWeek(id);
  await command(page, system.url, path + '/guide', {
    step: 'calendar',
    expectedVersion: 1,
    notes: { needs: 'Promenad', together: 'Fredag' },
  });
  await panel
    .getByLabel('Det vi behöver den här veckan')
    .fill('Återhämtning ihop');
  await button('Behåll mitt förslag').click();
  await expect(panel.getByLabel('Tid för varandra och familjen')).toHaveValue(
    'Fredag',
    { timeout: 3000 },
  );
  const latest = (await (await page.request.get(system.url + path)).json())
    .guide;
  expect(latest).toMatchObject({
    step: 'calendar',
    notes: { needs: 'Återhämtning ihop', together: 'Fredag' },
  });
  if (current !== week) {
    await command(page, system.url, apiWeek(id, current) + '/guide', {
      step: 'checkin',
      expectedVersion: 0,
    });
    await command(page, system.url, apiWeek(id, current) + '/guide', {
      step: 'calendar',
      expectedVersion: 1,
      notes: latest.notes,
    });
  }
  await page.goto(system.url + '/overview/' + id);
  await expect(
    page.getByText('Veckostund · Kalender', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Återhämtning ihop');
});

test('seven stages guard an open dinner editor and let two members change the same shopping trip', async ({
  page,
  browser,
  system,
}) => {
  test.setTimeout(50000);
  const { id, panel, button, member } = await newConversation(page, system.url);
  const other = await browser.newContext();
  try {
    const b = await other.newPage();
    const peer = await login(b, system.url, 'household-peer@example.test');
    const group = (
      await (await page.request.get(system.url + '/api/groups')).json()
    )[0];
    const invite = await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'household-peer@example.test' },
    );
    await command(
      b,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    await panel.getByLabel('Det vi behöver den här veckan').fill('Vila');
    for (const name of [
      'Till kalendern',
      'Till prioriteringar',
      'Till ansvar',
      'Till middagar',
    ])
      await button(name).click();
    const mon = panel.getByRole('article', { name: 'måndag 14 december' });
    await mon.getByRole('button', { name: 'Planera middag' }).click();
    await mon.getByLabel('Typ av middag').selectOption('text');
    await mon.getByLabel('Maträtt').fill('Curry');
    await mon.getByLabel('Portioner').fill('2');
    await expect(button('Till inköp')).toBeDisabled({ timeout: 2000 });
    await expect(button('Pausa veckostunden')).toBeDisabled();
    await button('Spara middag').click();
    await expect(mon).toContainText('Curry');
    await open(b, system.url, id);
    const peerPanel = b.getByRole('region', { name: 'Vår veckostund' });
    const click = (name: string) =>
      peerPanel.getByRole('button', { name, exact: true }).click();
    await click('Fortsätt veckostunden');
    await expect(peerPanel).toContainText('Curry');
    const peerDay = peerPanel.getByRole('article', {
      name: 'måndag 14 december',
    });
    await expect(peerDay).toContainText('2 portioner');
    await peerDay.getByRole('button', { name: 'Ändra middag' }).click();
    await peerDay.getByLabel('Portioner').fill('3');
    await click('Spara middag');
    await expect(peerDay).toContainText('3 portioner');
    await click('Till inköp');
    await click('Planera inköp');
    await peerPanel.getByLabel('Vem handlar?').selectOption(peer.id);
    await peerPanel.getByLabel('Inköpsdatum').fill('2026-12-13');
    await expect(
      peerPanel.getByRole('button', { name: 'Till vår plan' }),
    ).toBeDisabled();
    await click('Spara inköp');
    await expect(
      peerPanel.getByRole('button', { name: 'Ändra inköp' }),
    ).toBeVisible();
    await page.reload();
    await button('Fortsätt veckostunden').click();
    await button('Ändra inköp').click();
    await expect(panel.getByLabel('Vem handlar?')).toHaveValue(peer.id);
    await panel.getByLabel('Vem handlar?').selectOption(member.id);
    await panel.getByLabel('Inköpsdatum').fill('2026-12-12');
    await button('Spara inköp').click();
    await button('Till vår plan').click();
    await expect(panel).toContainText('2026-12-12');
    await button('Bekräfta veckoplanen').click();
    await expect(button('Avsluta veckostunden')).toBeVisible();
    await b.reload();
    await peerPanel
      .getByText('Veckoplanen är bekräftad', { exact: true })
      .waitFor();
    await b.getByText('Bekräftade veckoplaner', { exact: true }).click();
    const history = b.getByRole('region', { name: 'Bekräftade veckoplaner' });
    for (const value of [
      'Curry',
      '3 portioner',
      'Vila',
      '2026-12-12',
      'moment',
    ])
      await expect(history).toContainText(value);
    expect(
      (
        await (
          await b.request.get(system.url + '/api/workspaces/' + id + '/tasks')
        ).json()
      ).tasks,
    ).toHaveLength(1);
  } finally {
    await other.close();
  }
});

test('seven stages connects only this week’s project tasks and lets a member discard an unsaved grocery', async ({
  page,
  system,
}) => {
  const { id, button, panel } = await newConversation(page, system.url);
  const root = '/api/workspaces/' + id;
  const project = await command(page, system.url, root + '/projects', {
    title: 'Fjällresa',
  });
  await command(page, system.url, root + '/projects', { title: 'Köksbygge' });
  await command(page, system.url, root + '/tasks', {
    title: 'Boka tåg',
    projectId: project.id,
    plannedDate: week,
    status: 'planned',
  });
  for (const name of ['Till kalendern', 'Till prioriteringar', 'Till ansvar'])
    await button(name).click();
  await expect(panel.getByRole('link', { name: 'Fjällresa' })).toHaveAttribute(
    'href',
    '/workspaces/' + id + '/projects/' + project.id,
    { timeout: 2500 },
  );
  await expect(panel).not.toContainText('Köksbygge');
  await button('Till middagar').click();
  await button('Till inköp').click();
  await panel.getByLabel('Vara', { exact: true }).fill('Mjölk');
  await expect(button('Till vår plan')).toBeDisabled();
  await button('Rensa utkast').click();
  await button('Till vår plan').click();
  await expect(panel).toContainText('Boka tåg');
  await expect(panel).not.toContainText('Mjölk');
});
