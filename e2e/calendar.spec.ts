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
