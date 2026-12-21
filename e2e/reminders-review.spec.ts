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

test('prevents a new draft while opt-out is pending', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'optout-review@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await enable(page);
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**' + root(w) + '/preferences', async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  });
  try {
    await page
      .getByRole('button', { name: 'Stäng av mina påminnelser', exact: true })
      .click();
    await expect(
      page.getByRole('button', { name: 'Ny påminnelse', exact: true }),
    ).toBeDisabled();
  } finally {
    release();
  }
  await expect(
    page.getByText('Dina påminnelser är avstängda.', { exact: true }),
  ).toBeVisible();
});
for (const state of ['cancelled', 'delivered', 'failed'] as const)
  test(
    'reloads a ' + state + ' edit as noneditable and creates a fresh reminder',
    async ({ page, system }) => {
      const user = await login(
          page,
          system.url,
          'terminal-' + state + '@example.test',
        ),
        w = user.personalWorkspaceId;
      await open(page, system.url, w);
      await enable(page);
      await draft(page, 'Gammal');
      await save(page);
      const original = (
        await (await page.request.get(system.url + root(w))).json()
      ).reminders[0];
      await pending(page)
        .getByRole('button', { name: 'Redigera', exact: true })
        .click();
      if (state === 'cancelled')
        await command(
          page,
          system.url,
          root(w) + '/' + original.id + '/cancel',
          { expectedVersion: original.version },
        );
      else await system.deliverReminders(w, state === 'failed');
      await page
        .getByRole('button', { name: 'Spara påminnelse', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Läs in senaste versionen', exact: true })
        .click();
      await expect(page.getByLabel('Titel', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('status')).toContainText(
        'kan inte längre redigeras',
      );
      if (state === 'failed')
        await expect(
          page.getByRole('button', {
            name: 'Försök leverera igen',
            exact: true,
          }),
        ).toBeVisible();
      await draft(page, 'Ny efter ändring');
      await save(page);
      const rows = (await (await page.request.get(system.url + root(w))).json())
        .reminders;
      expect(
        rows.find((r: { title: string }) => r.title === 'Ny efter ändring').id,
      ).not.toBe(original.id);
    },
  );
test('retains the draft zone until an explicit conflict reload', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'zone-review@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await enable(page);
  await draft(page, 'Min ursprungliga tid');
  const time = await page
    .getByLabel('Datum och tid', { exact: true })
    .inputValue();
  await command(
    page,
    system.url,
    '/api/workspaces/' + w + '/planning-settings',
    { timeZone: 'Europe/Stockholm' },
  );
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  await expect(page.getByText('Tidszon: UTC', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Datum och tid', { exact: true })).toHaveValue(
    time,
  );
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('har ändrats');
  await page
    .getByRole('button', { name: 'Läs in senaste versionen', exact: true })
    .click();
  await expect(
    page.getByText('Tidszon: Europe/Stockholm', { exact: true }),
  ).toBeVisible();
});
test('allows a future second occurrence despite its earlier civil clock time', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'fold-review@example.test'),
    w = user.personalWorkspaceId;
  await page.route('**' + root(w) + '/context', (r) =>
    r.fulfill({
      json: {
        timeZone: 'Europe/Stockholm',
        now: '2027-10-31T00:45:00.000Z',
        localNow: '2027-10-31T02:45',
      },
    }),
  );
  await open(page, system.url, w);
  await enable(page);
  await draft(page, 'Andra halvtimmen');
  await page
    .getByLabel('Datum och tid', { exact: true })
    .fill('2027-10-31T02:30');
  await page
    .getByLabel('Om klockslaget inträffar två gånger', { exact: true })
    .selectOption('later');
  let submitted = false;
  await page.route('**' + root(w), async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    submitted = true;
    await r.fulfill({ status: 409, json: { code: 'CONFLICT' } });
  });
  await page
    .getByRole('button', { name: 'Spara påminnelse', exact: true })
    .click();
  await expect.poll(() => submitted).toBe(true);
});
test('does not steal typing focus when a delayed dismissal finishes', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'dismiss-focus@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await enable(page);
  await draft(page, 'Levererad');
  await save(page);
  await system.deliverReminders(w);
  await page
    .getByRole('button', { name: 'Uppdatera påminnelser', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Avfärda', exact: true }),
  ).toBeVisible();
  await draft(page, 'Fortsatt ');
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**' + root(w) + '/deliveries/*/dismiss', async (r) => {
    const response = await r.fetch();
    await held;
    await r.fulfill({ response });
  });
  try {
    await page.getByRole('button', { name: 'Avfärda', exact: true }).click();
    await page.getByLabel('Titel', { exact: true }).focus();
  } finally {
    release();
  }
  await expect(
    page.getByRole('button', { name: 'Avfärda', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Uppdatera påminnelser', exact: true }),
  ).toBeEnabled();
  await expect(page.getByLabel('Titel', { exact: true })).toBeFocused();
  await page.keyboard.type('skrivande');
  await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(
    'Fortsatt skrivande',
  );
});
test('does not restore closed-form focus after another control is chosen', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'close-focus@example.test'),
    w = user.personalWorkspaceId;
  await open(page, system.url, w);
  await enable(page);
  await draft(page, 'Utkast');
  await page.evaluate(() => {
    const original = requestAnimationFrame.bind(window),
      callbacks: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (callback) => {
      callbacks.push(callback);
      return callbacks.length;
    };
    Object.assign(window, {
      releaseReminderFrames: () => {
        window.requestAnimationFrame = original;
        for (const cb of callbacks) cb(performance.now());
      },
    });
  });
  await page
    .getByRole('button', { name: 'Stäng formuläret', exact: true })
    .click();
  const chosen = page.getByRole('checkbox', {
    name: 'Visa även avfärdade',
    exact: true,
  });
  await chosen.focus();
  await page.evaluate(() =>
    (
      window as unknown as { releaseReminderFrames: () => void }
    ).releaseReminderFrames(),
  );
  await expect(chosen).toBeFocused();
});
