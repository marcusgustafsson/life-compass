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

const event = (title: string) => ({
  title,
  description: '',
  location: '',
  category: 'activity',
  participantIds: [],
  kind: 'all_day',
  startDate: '2027-01-08',
  endDate: '2027-01-09',
});
const path = (w: string, date = '2027-01-08', view = 'day') =>
  '/workspaces/' + w + '/calendar?date=' + date + '&view=' + view;
test('creates timed and all-day events, navigates the calendar and follows planned tasks and milestones', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'calendar@example.test'),
    p = '/api/workspaces/' + user.personalWorkspaceId;
  await command(page, system.url, p + '/tasks', {
    title: 'Packa väskan',
    plannedDate: '2027-01-08',
  });
  await command(page, system.url, p + '/plans/2027', {
    timeZone: 'Europe/Stockholm',
    vision: '',
    theme: 'År',
    priorities: '',
    more: '',
    less: '',
    quarters: [1, 2, 3, 4].map((quarter) => ({
      quarter,
      theme: '',
      priorities: '',
    })),
  });
  await command(page, system.url, p + '/plans/2027/milestones', {
    title: 'Första etappen',
    description: '',
    successDefinition: '',
    targetDate: '2027-01-08',
    areaId: null,
    goalId: null,
    assigneeId: null,
    status: 'planned',
  });
  await page.goto(system.url + path(user.personalWorkspaceId));
  await expect(
    page.getByRole('heading', { name: 'Kalender', level: 1, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Uppgift: Packa väskan' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Milstolpe: Första etappen' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Ny händelse', exact: true }).click();
  await page.getByLabel('Händelsens namn').fill('Middag tillsammans');
  await page.getByLabel('Typ av tid').selectOption('timed');
  await page.getByLabel('Starttid', { exact: true }).fill('2027-01-08T18:00');
  await page.getByLabel('Längd i minuter').fill('90');
  await page.getByLabel('Plats', { exact: true }).fill('Hemma');
  await page.getByRole('checkbox', { name: 'calendar', exact: true }).check();
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await expect(
    page.getByRole('button', {
      name: 'Redigera Middag tillsammans',
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Ny händelse', exact: true }).click();
  await page.getByLabel('Händelsens namn').fill('Lugn helg');
  await page.getByLabel('Första dagen').fill('2027-01-08');
  await page.getByLabel('Sista dagen').fill('2027-01-09');
  await page.getByLabel('Kategori').selectOption('recovery');
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await page.getByRole('link', { name: 'Nästa dag', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Redigera Lugn helg', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Redigera Middag tillsammans',
      exact: true,
    }),
  ).toHaveCount(0);
  await page.getByLabel('Visning', { exact: true }).selectOption('week');
  await expect(
    page.getByRole('link', { name: 'Uppgift: Packa väskan' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Redigera Lugn helg', exact: true })
    .first()
    .click();
  await expect(page.getByLabel('Sista dagen')).toHaveValue('2027-01-09');
  await page
    .getByRole('checkbox', { name: 'Inställd händelse', exact: true })
    .check();
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await expect(
    page.getByRole('button', { name: 'Redigera Lugn helg', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('checkbox', {
      name: 'Visa inställda händelser under vald period',
    })
    .check();
  await page
    .getByRole('button', { name: 'Redigera Lugn helg', exact: true })
    .click();
  await page
    .getByRole('checkbox', { name: 'Inställd händelse', exact: true })
    .uncheck();
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await page.getByLabel('Visning', { exact: true }).selectOption('month');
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
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('calendar-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
  await page.getByRole('link', { name: 'Uppgift: Packa väskan' }).click();
  await expect(
    page.getByRole('article', { name: 'Packa väskan', exact: true }),
  ).toBeVisible();
});
test('explains DST gap and overlap errors without losing the event draft', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'dst@example.test');
  await page.goto(system.url + path(user.personalWorkspaceId, '2027-03-28'));
  await page.getByRole('button', { name: 'Ny händelse', exact: true }).click();
  await page.getByLabel('Händelsens namn').fill('Viktig träff');
  await page.getByLabel('Typ av tid').selectOption('timed');
  await page.getByLabel('Starttid', { exact: true }).fill('2027-03-28T02:30');
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await expect(page.getByRole('alert')).toContainText('Starttiden finns inte');
  await expect(page.getByLabel('Händelsens namn')).toHaveValue('Viktig träff');
  await page.getByLabel('Starttid', { exact: true }).fill('2027-10-31T02:30');
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await expect(page.getByRole('alert')).toContainText('två gånger');
  await page.getByLabel('Vid dubbla klockslag').selectOption('later');
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await expect(page).toHaveURL(
    system.url + path(user.personalWorkspaceId, '2027-10-31'),
  );
  await expect(
    page.getByRole('button', { name: 'Redigera Viktig träff', exact: true }),
  ).toBeVisible();
  const result = await (
    await page.request.get(
      system.url +
        '/api/workspaces/' +
        user.personalWorkspaceId +
        '/calendar/view?from=2027-10-31&to=2027-11-01',
    )
  ).json();
  expect(result.events[0].startAt).toBe('2027-10-31T01:30:00.000Z');
});
test('retains a newly unavailable participant choice, shares group events and clears a revoked editor', async ({
  page,
  browser,
  system,
}) => {
  const context = await browser.newContext(),
    member = await context.newPage();
  try {
    const a = await login(page, system.url, 'calowner@example.test'),
      b = await login(member, system.url, 'calmember@example.test');
    const group = await command(page, system.url, '/api/groups', {
        name: 'Vännernas kalender',
      }),
      invite = await command(
        page,
        system.url,
        '/api/groups/' + group.id + '/invitations',
        { email: 'calmember@example.test' },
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
      ).workspaceId,
      p = '/api/workspaces/' + w;
    await command(
      page,
      system.url,
      '/api/workspaces/' + a.personalWorkspaceId + '/calendar/events',
      event('Privat träff'),
    );
    const shared = await command(
      page,
      system.url,
      p + '/calendar/events',
      event('Vår träff'),
    );
    await member.goto(system.url + path(w));
    await expect(
      member.getByRole('button', { name: 'Redigera Vår träff', exact: true }),
    ).toBeVisible();
    await expect(member.getByText('Privat träff', { exact: true })).toHaveCount(
      0,
    );
    await member
      .getByRole('button', { name: 'Redigera Vår träff', exact: true })
      .click();
    await member.getByLabel('Händelsens namn').fill('Medlemmens utkast');
    await page.goto(system.url + path(w));
    await page
      .getByRole('button', { name: 'Ny händelse', exact: true })
      .click();
    await page.getByLabel('Händelsens namn').fill('Nytt utkast');
    await page
      .getByRole('checkbox', { name: 'calmember', exact: true })
      .check();
    await command(
      page,
      system.url,
      '/api/groups/' + group.id + '/members/' + b.id,
      {},
      'DELETE',
    );
    const read = page.waitForResponse('**/calendar/view?*');
    await page.evaluate(() => {
      dispatchEvent(new Event('offline'));
      dispatchEvent(new Event('online'));
    });
    await read;
    const choice = page.getByRole('checkbox', { name: /calmember/ });
    await expect(choice).toBeChecked();
    await expect(choice).toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Spara händelse' }).click();
    expect(
      (
        await (
          await page.request.get(
            system.url + p + '/calendar/view?from=2027-01-08&to=2027-01-09',
          )
        ).json()
      ).events,
    ).toHaveLength(1);
    await choice.uncheck();
    await page.getByRole('button', { name: 'Spara händelse' }).click();
    await expect(
      page.getByRole('button', { name: 'Redigera Nytt utkast', exact: true }),
    ).toBeVisible();
    await member.evaluate(() => {
      dispatchEvent(new Event('offline'));
      dispatchEvent(new Event('online'));
    });
    await expect(member.getByLabel('Händelsens namn')).toHaveCount(0);
    expect(
      (
        await member.request.get(
          system.url + p + '/calendar/events/' + shared.id,
        )
      ).status(),
    ).toBe(404);
  } finally {
    await context.close();
  }
});
test('reloads a moved event after conflict and preserves a newer draft when an earlier save returns late', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'calconflict@example.test'),
    p = '/api/workspaces/' + user.personalWorkspaceId;
  const original = await command(
    page,
    system.url,
    p + '/calendar/events',
    event('Träff'),
  );
  await page.goto(system.url + path(user.personalWorkspaceId));
  await page
    .getByRole('button', { name: 'Redigera Träff', exact: true })
    .click();
  await page.getByLabel('Händelsens namn').fill('Mitt utkast');
  await command(
    page,
    system.url,
    p + '/calendar/events/' + original.id + '/edit',
    {
      ...original,
      ...event('Flyttad'),
      startDate: '2027-02-01',
      endDate: '2027-02-02',
      expectedVersion: 1,
    },
  );
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await expect(page.getByRole('alert')).toContainText('ändrats');
  await expect(page.getByLabel('Händelsens namn')).toHaveValue('Mitt utkast');
  await page.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(page.getByLabel('Första dagen')).toHaveValue('2027-02-01');
  await page.getByLabel('Händelsens namn').fill('Sparad träff');
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    arrived = new Promise<void>((r) => (started = r));
  await page.route(
    '**' + p + '/calendar/events/' + original.id + '/edit',
    async (route) => {
      const response = await route.fetch();
      started();
      await gate;
      await route.fulfill({ response });
    },
  );
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await arrived;
  await expect(page.getByLabel('Händelsens namn')).toBeDisabled();
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await page.getByRole('button', { name: 'Ny händelse', exact: true }).click();
  await page.getByLabel('Händelsens namn').fill('Nyare utkast');
  release();
  await expect(page.getByLabel('Händelsens namn')).toHaveValue('Nyare utkast');
  await expect(page.getByLabel('Händelsens namn')).toBeEnabled();
});
test('preserves calendar return links and discards private editors and late responses on workspace change', async ({
  page,
  system,
}) => {
  const fake = '00000000-0000-4000-8000-000000000001';
  await page.goto(system.url + path(fake));
  await expect(
    page.getByRole('link', { name: 'Logga in eller skapa konto' }),
  ).toHaveAttribute(
    'href',
    '/account?returnTo=' + encodeURIComponent(path(fake)),
  );
  const user = await login(page, system.url, 'calscope@example.test'),
    group = await command(page, system.url, '/api/groups', {
      name: 'Delad kalender',
    }),
    w = (
      await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json()
    ).workspaceId;
  const p = '/api/workspaces/' + user.personalWorkspaceId;
  await command(page, system.url, p + '/calendar/events', event('Bara min'));
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/calendar/events',
    event('Vår kalender'),
  );
  await page.goto(system.url + path(user.personalWorkspaceId));
  await page
    .getByRole('button', { name: 'Redigera Bara min', exact: true })
    .click();
  await page.getByLabel('Händelsens namn').fill('Privat utkast');
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    arrived = new Promise<void>((r) => (started = r));
  await page.route('**' + p + '/calendar/view?*', async (route) => {
    const response = await route.fetch();
    started();
    await gate;
    await route.fulfill({ response }).catch(() => {});
  });
  await page.evaluate(() => {
    dispatchEvent(new Event('offline'));
    dispatchEvent(new Event('online'));
  });
  await arrived;
  await page.evaluate((next) => {
    history.pushState({}, '', next);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path(w));
  await expect(
    page.getByRole('button', { name: 'Redigera Vår kalender', exact: true }),
  ).toBeVisible();
  release();
  await expect(page.getByLabel('Händelsens namn')).toHaveCount(0);
  await expect(page.getByText('Bara min', { exact: true })).toHaveCount(0);
});
test('keeps the new workspace and draft after an old out-of-range save returns', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'latecalendar@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Ny arbetsyta',
  });
  const w = (
    await (
      await page.request.get(system.url + '/api/groups/' + group.id)
    ).json()
  ).workspaceId;
  const p = '/api/workspaces/' + user.personalWorkspaceId;
  await page.goto(system.url + path(user.personalWorkspaceId));
  await page.getByRole('button', { name: 'Ny händelse', exact: true }).click();
  await page.getByLabel('Händelsens namn').fill('Sen privat sparning');
  await page.getByLabel('Första dagen').fill('2027-02-01');
  await page.getByLabel('Sista dagen').fill('2027-02-01');
  let release!: () => void, started!: () => void, delivered!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    arrived = new Promise<void>((r) => (started = r)),
    done = new Promise<void>((r) => (delivered = r));
  await page.route('**' + p + '/calendar/events', async (route) => {
    const response = await route.fetch();
    started();
    await gate;
    await route.fulfill({ response }).catch(() => {});
    delivered();
  });
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await arrived;
  await page.evaluate((next) => {
    history.pushState({}, '', next);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path(w));
  await page.getByRole('button', { name: 'Ny händelse', exact: true }).click();
  await page.getByLabel('Händelsens namn').fill('Gruppens nya utkast');
  let oldReads = 0;
  await page.route('**' + p + '/calendar/view?*', async (route) => {
    oldReads++;
    await route.continue();
  });
  release();
  await done;
  // Allow the deliberately released response to execute its complete continuation.
  await page.waitForTimeout(250);
  await expect(page).toHaveURL(system.url + path(w));
  await expect(page.getByLabel('Händelsens namn')).toHaveValue(
    'Gruppens nya utkast',
  );
  expect(oldReads).toBe(0);
});
test('distinguishes repeated clock times', async ({ page, system }) => {
  const user = await login(page, system.url, 'clockdisplay@example.test'),
    p = '/api/workspaces/' + user.personalWorkspaceId;
  await command(page, system.url, p + '/calendar/events', {
    ...event('Omställning'),
    kind: 'timed',
    localStart: '2027-10-31T02:30',
    timeZone: 'Europe/Stockholm',
    durationMinutes: 60,
    disambiguation: 'earlier',
  });
  await page.goto(system.url + path(user.personalWorkspaceId, '2027-10-31'));
  const entry = page
    .getByRole('button', { name: 'Redigera Omställning', exact: true })
    .locator('..');
  await expect(entry).toContainText('UTC+02:00');
  await expect(entry).toContainText('UTC+01:00');
});
test('renders server-supported zones absent in the browser', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'newzone@example.test'),
    p = '/api/workspaces/' + user.personalWorkspaceId;
  await command(page, system.url, p + '/calendar/events', {
    ...event('Ny tidszon'),
    kind: 'timed',
    localStart: '2027-01-08T10:00',
    timeZone: 'America/Coyhaique',
    durationMinutes: 60,
    disambiguation: 'reject',
  });
  await command(page, system.url, p + '/planning-settings', {
    timeZone: 'America/Coyhaique',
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
  await page.goto(system.url + path(user.personalWorkspaceId));
  await expect(
    page.getByRole('button', { name: 'Redigera Ny tidszon', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('2027-01-08 10:00 UTC-03:00', { exact: true }),
  ).toBeVisible();
});
test('focuses and reveals the editor from a late-month event and restores the trigger on cancel', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'focuscalendar@example.test');
  await command(
    page,
    system.url,
    '/api/workspaces/' + user.personalWorkspaceId + '/calendar/events',
    {
      ...event('Månadens slut'),
      startDate: '2027-01-31',
      endDate: '2027-02-01',
    },
  );
  await page.goto(
    system.url + path(user.personalWorkspaceId, '2027-01-01', 'month'),
  );
  const trigger = page.getByRole('button', {
    name: 'Redigera Månadens slut',
    exact: true,
  });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Händelsens namn')).toBeFocused();
  await expect(page.getByLabel('Händelsens namn')).toBeInViewport();
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await expect(trigger).toBeFocused();
});
test('renders a midnight rollback appointment on its actual civil date', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'midnightcalendar@example.test'),
    p = '/api/workspaces/' + user.personalWorkspaceId;
  await command(page, system.url, p + '/planning-settings', {
    timeZone: 'America/St_Johns',
  });
  await command(page, system.url, p + '/calendar/events', {
    ...event('Sen oktober'),
    kind: 'timed',
    localStart: '2009-11-01T02:45',
    timeZone: 'UTC',
    durationMinutes: 10,
    disambiguation: 'reject',
  });
  await page.goto(system.url + path(user.personalWorkspaceId, '2009-10-31'));
  await expect(
    page.getByRole('button', { name: 'Redigera Sen oktober', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Nästa dag', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Redigera Sen oktober', exact: true }),
  ).toHaveCount(0);
});

test('compares the week by hour with scoped planning and mobile day selection', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'grid@example.test'),
    id = user.personalWorkspaceId,
    p = '/api/workspaces/' + id;
  await command(page, system.url, p + '/weekly/2027-01-04', {
    expectedVersion: 0,
    focus: '',
    reflection: '',
    recovery: '',
    priorities: [
      {
        id: crypto.randomUUID(),
        title: 'Vara ute',
        why: '',
        areaId: null,
        valueId: null,
        roleId: null,
        goalId: null,
      },
    ],
  });
  await command(page, system.url, p + '/tasks', { title: 'Boka bord' });
  await command(page, system.url, p + '/tasks', {
    title: 'Hämta paket',
    plannedDate: '2027-01-05',
  });
  await command(page, system.url, p + '/tasks', {
    title: 'Pausad',
    status: 'paused',
  });
  for (const [title, start] of [
    ['Löpning', '08:00'],
    ['Frukost', '08:30'],
  ] as const)
    await command(page, system.url, p + '/calendar/events', {
      ...event(title),
      kind: 'timed',
      localStart: '2027-01-04T' + start,
      timeZone: 'Europe/Stockholm',
      durationMinutes: 60,
      disambiguation: 'reject',
    });
  for (const [title, localStart, category] of [
    ['Läsning', '2027-01-05T10:00', 'recovery'],
    ['Avstämning', '2027-01-06T09:00', 'review'],
    ['Fokus', '2027-01-07T08:30', 'activity'],
    ['Promenad', '2027-01-09T11:00', 'recovery'],
  ] as const)
    await command(page, system.url, p + '/calendar/events', {
      ...event(title),
      kind: 'timed',
      category,
      localStart,
      timeZone: 'Europe/Stockholm',
      durationMinutes: 90,
      disambiguation: 'reject',
    });
  await page.goto(system.url + path(id, '2027-01-04', 'week'));
  await expect(
    page.getByRole('heading', { name: 'Vecka 1', exact: true }),
  ).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Planering', exact: true });
  const mobile = info.project.name === 'mobile';
  await expect(toggle).toHaveAttribute('aria-expanded', String(!mobile));
  if (mobile) await toggle.click();
  const panel = page.getByRole('complementary', { name: 'Planering' });
  await expect(panel).toContainText('Vara ute');
  await expect(panel).toContainText('Boka bord');
  await expect(panel).not.toContainText('Hämta paket');
  await expect(panel).not.toContainText('Pausad');
  const grid = page.getByRole('region', { name: 'Veckoschema' });
  const run = grid.getByRole('button', { name: 'Redigera Löpning' });
  const breakfast = grid.getByRole('button', { name: 'Redigera Frukost' });
  await expect(run).toBeVisible();
  const a = (await run.boundingBox())!,
    b = (await breakfast.boundingBox())!;
  expect(b.y).toBeGreaterThan(a.y);
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1);
  await run.focus();
  await expect
    .soft(grid.getByText('Löpning · 08:00–09:00', { exact: false }))
    .toBeVisible({ timeout: 800 });
  await toggle.focus();
  await page.screenshot({ path: info.outputPath('week.png'), fullPage: true });
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await toggle.click();
  await expect(panel).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath('collapsed.png'),
    fullPage: true,
  });
  await run.press('Enter');
  await expect(page.getByLabel('Händelsens namn')).toBeFocused();
  await page.getByRole('button', { name: 'Avbryt' }).click();
  await expect(run).toBeFocused();
  if (mobile) {
    await page
      .getByRole('link', { name: /tisdag 5 januari/ })
      .first()
      .click();
    await expect(grid).toContainText('Hämta paket');
  }
  await page.getByRole('link', { name: 'Nästa vecka' }).click();
  await expect(
    page.getByRole('heading', { name: 'Vecka 2', exact: true }),
  ).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(panel).toContainText('Inga prioriteringar');
  await expect(panel).not.toContainText('Vara ute');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(grid).toBeVisible();
});
test('compares the week safely after panel retries, late reads and denial', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'panel@example.test'),
    id = user.personalWorkspaceId,
    p = '/api/workspaces/' + id;
  await command(page, system.url, p + '/tasks', { title: 'Bara här' });
  await command(page, system.url, p + '/weekly/2027-01-04', {
    expectedVersion: 0,
    focus: '',
    reflection: '',
    recovery: '',
    priorities: [
      {
        id: crypto.randomUUID(),
        title: 'Tidigare veckas mål',
        why: '',
        areaId: null,
        valueId: null,
        roleId: null,
        goalId: null,
      },
    ],
  });
  let attempts = 0;
  await page.route('**' + p + '/everyday/view', async (r) => {
    if (++attempts === 1)
      await r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } });
    else await r.continue();
  });
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  let done!: () => void;
  const released = new Promise<void>((resolve) => {
    done = resolve;
  });
  await page.route('**' + p + '/weekly/2027-01-04', async (r) => {
    const response = await r.fetch();
    await wait;
    await r.fulfill({ response }).catch(() => {});
    done();
  });
  await page.goto(system.url + path(id, '2027-01-04', 'week'));
  const toggle = page.getByRole('button', { name: 'Planering', exact: true });
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.click();
  const panel = page.getByRole('complementary', { name: 'Planering' });
  await panel.getByRole('button', { name: 'Försök igen' }).click();
  await expect(panel).toContainText('Bara här');
  await page.getByRole('link', { name: 'Nästa vecka' }).click();
  await expect(
    panel.getByRole('link', { name: 'Veckoplanering' }),
  ).toHaveAttribute('href', '/workspaces/' + id + '/week/2027-01-11');
  release();
  await released;
  await expect(panel).toContainText('Inga prioriteringar');
  await expect(panel).not.toContainText('Tidigare veckas mål');
  await page.route('**' + p + '/weekly/2027-01-18', async (r) => {
    await page.route('**/api/overview/' + id, (deny) =>
      deny.fulfill({ status: 403, json: { code: 'FORBIDDEN' } }),
    );
    await r.fulfill({ status: 403, json: { code: 'FORBIDDEN' } });
  });
  await page.getByRole('link', { name: 'Nästa vecka' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('Bara här')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Veckoschema' })).toHaveCount(
    0,
  );
});
test('compares the week with accessible dates, focus recovery and overnight times', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'night@example.test'),
    id = user.personalWorkspaceId,
    p = '/api/workspaces/' + id;
  await command(page, system.url, p + '/tasks', {
    title: 'Boka tid',
    plannedDate: '2027-01-04',
  });
  await command(page, system.url, p + '/calendar/events', {
    ...event('Nattåg'),
    kind: 'timed',
    localStart: '2027-01-04T23:30',
    timeZone: 'Europe/Stockholm',
    durationMinutes: 90,
    disambiguation: 'reject',
  });
  await page.goto(system.url + path(id, '2027-01-04', 'week'));
  const create = page.getByRole('button', { name: 'Ny händelse' });
  await create.press('Enter');
  await page.getByRole('button', { name: 'Avbryt' }).click();
  await expect.soft(create).toBeFocused({ timeout: 1000 });
  const group = page.getByRole('group', { name: 'måndag 4 januari' });
  await expect
    .soft(group.getByRole('link', { name: 'Uppgift: Boka tid' }))
    .toBeVisible({ timeout: 1000 });
  if (info.project.name === 'mobile')
    await expect
      .soft(page.getByRole('button', { name: 'Redigera Nattåg' }).last())
      .toContainText('00:00–01:00', { timeout: 1000 });
  const appointment = page
    .getByRole('button', { name: 'Redigera Nattåg' })
    .first();
  await appointment.press('Enter');
  await page.getByRole('button', { name: 'Spara händelse' }).click();
  await expect(appointment).toBeFocused({ timeout: 2000 });
});
test('compares the week through a clock change and a crowded day without losing details', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'fall@example.test'),
    id = user.personalWorkspaceId,
    p = '/api/workspaces/' + id;
  await command(page, system.url, p + '/calendar/events', {
    ...event('Omställning'),
    kind: 'timed',
    localStart: '2027-10-31T02:30',
    timeZone: 'Europe/Stockholm',
    durationMinutes: 60,
    disambiguation: 'earlier',
  });
  await command(page, system.url, p + '/calendar/events', {
    ...event('Kort möte'),
    kind: 'timed',
    localStart: '2027-10-30T12:30',
    timeZone: 'Europe/Stockholm',
    durationMinutes: 5,
    disambiguation: 'reject',
  });
  for (const title of ['A'.repeat(80), 'Andra', 'Tredje'])
    await command(page, system.url, p + '/tasks', {
      title,
      plannedDate: '2027-10-31',
    });
  await page.goto(system.url + path(id, '2027-10-31', 'week'));
  const toggle = page.getByRole('button', { name: 'Planering', exact: true });
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) === 'true')
    await toggle.click();
  const grid = page.getByRole('region', { name: 'Veckoschema' });
  await expect(grid).toContainText('UTC+02:00');
  await expect(grid).toContainText('UTC+01:00');
  await grid.getByRole('button', { name: 'Visa 1 till' }).click();
  await expect(
    grid.getByRole('link', { name: 'Uppgift: Tredje' }),
  ).toBeVisible();
  await expect(
    grid.getByRole('button', { name: 'Redigera Kort möte' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath('clock-change.png'),
    fullPage: true,
  });
});
