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

test('creates, edits, archives and keeps compass drafts on concurrent conflict', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'alex@example.test');
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/compass',
  );
  await expect(
    page.getByRole('heading', { name: 'Livskompass', level: 1 }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Ny kompassdel' }).click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Återhämtning');
  await page
    .getByLabel('Vad betyder det för dig?')
    .fill('Min privata reflektion');
  await page.getByLabel('Önskad framtid').fill('Lugnare kvällar');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  const card = page.getByRole('article', { name: 'Återhämtning', exact: true });
  await expect(card).toContainText('Lugnare kvällar');
  await card.getByRole('button', { name: 'Redigera' }).click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Mitt utkast');
  const p = '/api/workspaces/' + user.personalWorkspaceId + '/compass';
  const row = (await (await page.request.get(system.url + p)).json()).items[0];
  await command(page, system.url, p + '/' + row.id, {
    ...row,
    title: 'Ändrad i annan flik',
    expectedVersion: row.version,
  });
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('ändrats');
  await expect(page.getByLabel('Rubrik', { exact: true })).toHaveValue(
    'Mitt utkast',
  );
  await page.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(page.getByLabel('Rubrik', { exact: true })).toHaveValue(
    'Ändrad i annan flik',
  );
  await page.getByLabel('Rubrik', { exact: true }).fill('Vila');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  const updated = page.getByRole('article', { name: 'Vila', exact: true });
  await updated.getByRole('button', { name: 'Arkivera' }).click();
  await expect(
    page.getByRole('article', { name: 'Vila', exact: true }),
  ).toHaveCount(0);
  await page.getByLabel('Visa arkiverade').check();
  await expect(
    page.getByRole('article', { name: 'Vila', exact: true }),
  ).toContainText('Arkiverad');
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
      path: info.outputPath('compass-' + colorScheme + '.png'),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test('preserves a protected compass deep link and separates personal from group content', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'alex@example.test');
  await command(
    page,
    system.url,
    '/api/workspaces/' + user.personalWorkspaceId + '/compass',
    {
      kind: 'value',
      title: 'Privat värdering',
      description: 'En hemlig anteckning',
    },
  );
  await command(page, system.url, '/auth/logout', {});
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/compass',
  );
  await page.getByRole('link', { name: 'Logga in eller skapa konto' }).click();
  await page.getByLabel('Namn').fill('Alex');
  await page.getByLabel('E-post för testkonto').fill('alex@example.test');
  await page.getByRole('button', { name: 'Fortsätt med testkonto' }).click();
  await expect(
    page.getByRole('article', { name: 'Privat värdering' }),
  ).toContainText('En hemlig anteckning');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Vänner',
  });
  const detail = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  await page.goto(
    system.url + '/workspaces/' + detail.workspaceId + '/compass',
  );
  await expect(
    page.getByRole('heading', { name: 'Livskompass', level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByText('En hemlig anteckning')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ny kompassdel' }).click();
  await page
    .getByLabel('Rubrik', { exact: true })
    .fill('Vår gemensamma riktning');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(
    page.getByRole('article', { name: 'Vår gemensamma riktning' }),
  ).toBeVisible();
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/compass',
  );
  await expect(
    page.getByRole('article', { name: 'Privat värdering' }),
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Vår gemensamma riktning' }),
  ).toHaveCount(0);
});

test('records immutable wheel history and compares renamed and archived areas with keyboard-accessible values', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'alex@example.test');
  const root = '/api/workspaces/' + user.personalWorkspaceId;
  const first = await command(page, system.url, root + '/compass', {
    kind: 'area',
    title: 'Återhämtning',
  });
  const second = await command(page, system.url, root + '/compass', {
    kind: 'area',
    title: 'Relationer',
  });
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/wheel',
  );
  await expect(
    page.getByRole('heading', { name: 'Livshjul', level: 1 }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Ny reflektion' }).click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Första reflektionen');
  await page.getByLabel('Reflektionsdatum').fill('2026-12-01');
  for (const title of ['Återhämtning', 'Relationer']) {
    await page.getByLabel(title, { exact: true }).check();
    const area = page.getByRole('group', { name: title, exact: true });
    await area.getByLabel('Nöjdhet (1–10)').fill('6');
    await area.getByLabel('Betydelse (1–10)').fill('9');
    await area.getByLabel('Egna tankar').fill('Bara mina tankar om ' + title);
  }
  await page.getByRole('button', { name: 'Spara reflektion' }).click();
  await expect(page.getByRole('table')).toContainText('Återhämtning');
  await command(page, system.url, root + '/compass/' + first.id, {
    ...first,
    title: 'Vila',
    archived: false,
    expectedVersion: 1,
  });
  await command(page, system.url, root + '/compass/' + second.id, {
    ...second,
    archived: true,
    expectedVersion: 1,
  });
  await page.reload();
  await expect(page.getByRole('table')).toContainText('Återhämtning');
  await page.getByRole('button', { name: 'Ny reflektion' }).click();
  await expect(page.getByLabel('Relationer', { exact: true })).toHaveCount(0);
  await page.getByLabel('Rubrik', { exact: true }).fill('Andra reflektionen');
  await page.getByLabel('Reflektionsdatum').fill('2026-12-20');
  await page.getByLabel('Vila', { exact: true }).check();
  const area = page.getByRole('group', { name: 'Vila', exact: true });
  await area.getByLabel('Nöjdhet (1–10)').fill('8');
  await area.getByLabel('Betydelse (1–10)').fill('9');
  await page.getByRole('button', { name: 'Spara reflektion' }).click();
  const history = (
    await (await page.request.get(system.url + root + '/assessments')).json()
  ).assessments;
  await page
    .getByLabel('Jämför med')
    .selectOption(
      history.find((a: { title: string }) => a.title === 'Första reflektionen')
        .id,
    );
  const table = page.getByRole('table');
  await expect(
    table.getByRole('row').filter({ hasText: 'Vila' }),
  ).toContainText('+2');
  await expect(
    table.getByRole('row').filter({ hasText: 'Relationer' }),
  ).toContainText('—');
  const bar = page.getByRole('button', { name: 'Vila: 8 av 10', exact: true });
  await bar.focus();
  await page.keyboard.press('Enter');
  await expect(bar).toHaveAttribute('aria-pressed', 'true');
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
      path: info.outputPath('wheel-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});

test('previews only selected fields, shares a read-only copy and revokes it after leaving the group', async ({
  page,
  browser,
  system,
}, info) => {
  const other = await browser.newContext();
  const recipient = await other.newPage();
  try {
    const user = await login(page, system.url, 'alex@example.test');
    await login(recipient, system.url, 'bea@example.test');
    const group = await command(recipient, system.url, '/api/groups', {
      name: 'Vännernas reflektioner',
    });
    const invite = await command(
      recipient,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'alex@example.test' },
    );
    await command(
      page,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const detail = await (
      await page.request.get(system.url + '/api/groups/' + group.id)
    ).json();
    const root = '/api/workspaces/' + user.personalWorkspaceId;
    const area = await command(page, system.url, root + '/compass', {
      kind: 'area',
      title: 'Återhämtning',
    });
    await command(page, system.url, root + '/assessments', {
      title: 'Privat rubrik',
      assessedOn: '2026-12-20',
      entries: [
        {
          areaId: area.id,
          satisfaction: 7,
          importance: 9,
          desired: 'Mer lugn',
          reflection: 'HEMLIG REFLEKTION',
          improvement: 'HEMLIG FÖRBÄTTRING',
        },
      ],
    });
    await page.goto(
      system.url + '/workspaces/' + user.personalWorkspaceId + '/wheel',
    );
    await page.getByRole('button', { name: 'Dela valda delar' }).click();
    const form = page.getByRole('region', { name: 'Välj vad du vill dela' });
    await expect(form.locator('input[type="checkbox"]:checked')).toHaveCount(0);
    await form
      .getByLabel('Grupp', { exact: true })
      .selectOption(detail.workspaceId);
    await form
      .getByLabel('Vem får läsa?')
      .selectOption({ label: 'Hela gruppen' });
    await expect(form.getByLabel('Rubrik för delningen')).toHaveValue(
      'Delad reflektion',
    );
    await form.getByLabel('Rubrik för delningen').fill('Något att prata om');
    await form.getByRole('button', { name: 'Förhandsvisa delning' }).click();
    await expect(form.getByRole('alert')).toContainText('minst ett område');
    await form.getByLabel('Återhämtning', { exact: true }).check();
    await form.getByLabel('Nöjdhet (1–10)', { exact: true }).check();
    await form.getByLabel('Önskad framtid', { exact: true }).check();
    await form.getByRole('button', { name: 'Förhandsvisa delning' }).click();
    const preview = page.getByRole('region', {
      name: 'Förhandsvisning av delningen',
    });
    await expect(preview).toContainText('även den som går med senare');
    await expect(preview).not.toContainText('Privat rubrik');
    await expect(preview).toContainText('Mer lugn');
    await expect(preview).not.toContainText('HEMLIG');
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
        path: info.outputPath('sharing-' + colorScheme + '.png'),
        fullPage: true,
      });
    }
    await preview.getByRole('button', { name: 'Bekräfta och dela' }).click();
    await expect(page.getByRole('status')).toContainText('Delningen är sparad');
    await recipient.goto(
      system.url + '/workspaces/' + detail.workspaceId + '/shared',
    );
    const copy = recipient.getByRole('article', { name: 'Något att prata om' });
    await expect(copy).toContainText('Mer lugn');
    await expect(recipient.getByText('HEMLIG', { exact: false })).toHaveCount(
      0,
    );
    await expect(copy.getByRole('button')).toHaveCount(0);
    await command(
      recipient,
      system.url,
      '/api/groups/' + group.id + '/members/' + user.id,
      {},
      'DELETE',
    );
    await page.goto(
      system.url + '/workspaces/' + user.personalWorkspaceId + '/shared',
    );
    await page
      .getByRole('article', { name: 'Något att prata om' })
      .getByRole('button', { name: 'Återkalla delning' })
      .click();
    await expect(
      page.getByRole('article', { name: 'Något att prata om' }),
    ).toHaveCount(0);
    await recipient.reload();
    await expect(
      recipient.getByRole('heading', { name: 'Delade reflektioner', level: 1 }),
    ).toBeVisible();
    await expect(recipient.getByRole('article')).toHaveCount(0);
  } finally {
    await other.close();
  }
});

async function delayedVisibilityCheck(page: Page) {
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((r) => {
      release = r;
    }),
    arrived = new Promise<void>((r) => {
      started = r;
    });
  await page.route('**/api/session', async (route) => {
    const response = await route.fetch();
    started();
    await gate;
    await route.fulfill({ response }).catch(() => {});
  });
  await page.evaluate(() =>
    window.dispatchEvent(new Event('visibilitychange')),
  );
  await arrived;
  return async () => {
    release();
    await page.unroute('**/api/session');
  };
}
test('retains compass and wheel drafts across hidden successful session revalidation', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'alex@example.test');
  await command(
    page,
    system.url,
    '/api/workspaces/' + user.personalWorkspaceId + '/compass',
    { kind: 'area', title: 'Vila' },
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/compass',
  );
  await page.getByRole('button', { name: 'Ny kompassdel' }).click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Oskickat utkast');
  await page
    .getByLabel('Vad betyder det för dig?')
    .fill('Min långa osparade text');
  let release = await delayedVisibilityCheck(page);
  try {
    await expect(page.getByLabel('Rubrik', { exact: true })).toBeHidden();
  } finally {
    await release();
  }
  await expect(page.getByLabel('Rubrik', { exact: true })).toHaveValue(
    'Oskickat utkast',
  );
  await expect(page.getByLabel('Vad betyder det för dig?')).toHaveValue(
    'Min långa osparade text',
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/wheel',
  );
  await page.getByRole('button', { name: 'Ny reflektion' }).click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Osparad reflektion');
  await page.getByLabel('Vila', { exact: true }).check();
  const field = page
    .getByRole('group', { name: 'Vila' })
    .getByLabel('Egna tankar');
  await field.fill('Tankar att behålla');
  release = await delayedVisibilityCheck(page);
  try {
    await expect(field).toBeHidden();
  } finally {
    await release();
  }
  await expect(field).toHaveValue('Tankar att behålla');
  await expect(page.getByLabel('Rubrik', { exact: true })).toHaveValue(
    'Osparad reflektion',
  );
  await command(page, system.url, '/auth/logout', {});
  await page.evaluate(() =>
    window.dispatchEvent(new Event('visibilitychange')),
  );
  await expect(
    page.getByRole('link', { name: 'Logga in eller skapa konto' }),
  ).toBeVisible();
  await expect(field).toHaveCount(0);
});
test('clears inaccessible group cards and drafts after conflict reload is denied', async ({
  page,
  browser,
  system,
}) => {
  const other = await browser.newContext(),
    owner = await other.newPage();
  try {
    const user = await login(page, system.url, 'alex@example.test');
    await login(owner, system.url, 'bea@example.test');
    const group = await command(owner, system.url, '/api/groups', {
      name: 'Grupp för utkast',
    });
    const invite = await command(
      owner,
      system.url,
      '/api/groups/' + group.id + '/invitations',
      { email: 'alex@example.test' },
    );
    await command(
      page,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const detail = await (
        await page.request.get(system.url + '/api/groups/' + group.id)
      ).json(),
      root = '/api/workspaces/' + detail.workspaceId + '/compass';
    const item = await command(owner, system.url, root, {
      kind: 'area',
      title: 'Grupphemlighet',
      description: 'Skyddad grupptext',
    });
    await page.goto(
      system.url + '/workspaces/' + detail.workspaceId + '/compass',
    );
    await page
      .getByRole('article', { name: 'Grupphemlighet' })
      .getByRole('button', { name: 'Redigera' })
      .click();
    await page.getByLabel('Rubrik', { exact: true }).fill('Hemligt utkast');
    await command(owner, system.url, root + '/' + item.id, {
      ...item,
      title: 'Annan ändring',
      archived: false,
      expectedVersion: 1,
    });
    await page.getByRole('button', { name: 'Spara', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('ändrats');
    await command(
      owner,
      system.url,
      '/api/groups/' + group.id + '/members/' + user.id,
      {},
      'DELETE',
    );
    let release!: () => void, started!: () => void;
    const gate = new Promise<void>((r) => {
        release = r;
      }),
      arrived = new Promise<void>((r) => {
        started = r;
      });
    await page.route(system.url + root, async (route) => {
      const response = await route.fetch();
      started();
      await gate;
      await route.fulfill({ response }).catch(() => {});
    });
    await page.getByRole('button', { name: 'Hämta senaste version' }).click();
    await arrived;
    try {
      await expect(page.getByRole('article')).toBeHidden();
      await expect(page.getByLabel('Rubrik', { exact: true })).toBeHidden();
    } finally {
      release();
      await page.unroute(system.url + root);
    }
    await expect(
      page.getByText('Skyddad grupptext', { exact: false }),
    ).toHaveCount(0);
    await expect(page.getByLabel('Rubrik', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('article')).toHaveCount(0);
  } finally {
    await other.close();
  }
});

test('requires a new sharing preview after the author name changes', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'alex@example.test');
  const root = '/api/workspaces/' + user.personalWorkspaceId;
  const area = await command(page, system.url, root + '/compass', {
    kind: 'area',
    title: 'Vila',
  });
  await command(page, system.url, root + '/assessments', {
    title: 'Namnbyte',
    assessedOn: '2026-12-20',
    entries: [{ areaId: area.id, satisfaction: 7, importance: 9 }],
  });
  const group = await command(page, system.url, '/api/groups', {
    name: 'Profilgruppen',
  });
  await command(page, system.url, '/api/groups', { name: 'Profilgruppen' });
  const detail = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/wheel',
  );
  await page.getByRole('button', { name: 'Dela valda delar' }).click();
  const form = page.getByRole('region', { name: 'Välj vad du vill dela' });
  const chooser = form.getByLabel('Grupp', { exact: true });
  const label = 'Profilgruppen · ' + detail.workspaceId.slice(0, 8);
  await expect(
    chooser.getByRole('option', { name: /^Profilgruppen · / }),
  ).toHaveCount(2);
  await chooser.selectOption({ label });
  await form
    .getByLabel('Vem får läsa?')
    .selectOption({ label: 'Hela gruppen' });
  await expect(chooser).toHaveValue(detail.workspaceId);
  await form.getByLabel('Vila', { exact: true }).check();
  await form.getByLabel('Nöjdhet (1–10)', { exact: true }).check();
  await form.getByRole('button', { name: 'Förhandsvisa delning' }).click();
  const preview = page.getByRole('region', {
    name: 'Förhandsvisning av delningen',
  });
  await expect(preview).toContainText('Delad av alex');
  const destination = 'Till ' + label;
  await expect(preview).toContainText(destination);
  await command(page, system.url, '/api/onboarding', {
    displayName: 'Alex uppdaterad',
  });
  await preview.getByRole('button', { name: 'Bekräfta och dela' }).click();
  await expect(preview.getByRole('alert')).toContainText('namn har ändrats');
  expect(
    (
      await (
        await page.request.get(system.url + '/api/published-assessments')
      ).json()
    ).copies,
  ).toEqual([]);
  await preview.getByRole('button', { name: 'Hämta senaste version' }).click();
  await form.getByRole('button', { name: 'Förhandsvisa delning' }).click();
  await expect(preview).toContainText('Delad av Alex uppdaterad');
  await expect(preview).toContainText(destination);
  await preview.getByRole('button', { name: 'Bekräfta och dela' }).click();
  await expect(page.getByRole('status')).toContainText('Delningen är sparad');
  expect(
    (
      await (
        await page.request.get(system.url + '/api/published-assessments')
      ).json()
    ).copies[0].authorName,
  ).toBe('Alex uppdaterad');
});

test('identifies who can read a new wheel entry before a workspace switch or a save', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'scope@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Hemma',
  });
  const detail = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/wheel',
  );
  const main = page.getByRole('main');
  await expect(main).toContainText('Bara du kan läsa det du sparar här');
  const select = page.getByRole('combobox', { name: 'Visa arbetsyta' });
  await select.selectOption(detail.workspaceId);
  await expect(main).toContainText('Alla i gruppen kan läsa hela reflektionen');
  await expect(main).not.toContainText('Bara du kan läsa');
  await expect(
    main.getByRole('button', { name: 'Dela valda delar' }),
  ).toHaveCount(0);
  await select.selectOption(user.personalWorkspaceId);
  await expect(main).toContainText('Bara du kan läsa det du sparar här');
  await expect(main).not.toContainText(
    'Alla i gruppen kan läsa hela reflektionen',
  );
});

test('guides an empty reflections page to the right wheel without publishing anything', async ({
  page,
  system,
}) => {
  const base = system.url;
  const user = await login(page, base, 'guidance@example.test');
  const group = await command(page, base, '/api/groups', { name: 'Hemma' });
  const { workspaceId } = await (
    await page.request.get(base + '/api/groups/' + group.id)
  ).json();
  const writes: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST') writes.push(req.url());
  });
  for (const [id, label, scope] of [
    [
      user.personalWorkspaceId,
      'Öppna mitt livshjul',
      /Bara du kan läsa det du sparar/,
    ],
    [
      workspaceId,
      'Öppna gruppens livshjul',
      /Alla i gruppen kan läsa hela reflektionen/,
    ],
  ] as const) {
    const root = base + '/workspaces/' + id;
    await page.goto(root + '/shared');
    await expect(
      page.getByText('Här finns inga delade reflektioner än.'),
    ).toBeVisible();
    const link = page.getByRole('link', { name: label, exact: true });
    await expect(link).toBeVisible();
    await link.press('Enter');
    await expect(page).toHaveURL(root + '/wheel');
    await expect(page.getByText(scope)).toBeVisible();
  }
  expect(writes).toEqual([]);
});
