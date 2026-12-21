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
