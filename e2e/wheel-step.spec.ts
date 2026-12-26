import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { command, login } from './wheel-fixtures';
async function openNextStep(
  page: Page,
  base: string,
  workspace: string,
  nextAction = 'Ta en kvällspromenad',
) {
  const root = '/api/workspaces/' + workspace;
  const rest = await command(page, base, root + '/compass', {
    kind: 'area',
    title: 'Återhämtning',
  });
  const leisure = await command(page, base, root + '/compass', {
    kind: 'area',
    title: 'Fritid',
  });
  const source = await command(page, base, root + '/assessments', {
    title: 'Oförändrad reflektion',
    assessedOn: '2026-12-19',
    entries: [
      {
        areaId: rest.id,
        nextAction,
        reflection: 'Endast i livshjulet',
        satisfaction: 4,
      },
      { areaId: leisure.id, satisfaction: 6 },
    ],
  });
  await page.goto(base + '/workspaces/' + workspace + '/wheel');
  await page.getByRole('button', { name: 'Återhämtning: 4 av 10' }).click();
  const start = page.getByRole('button', { name: 'Planera nästa steg' });
  await expect(start).toBeVisible();
  await start.press('Enter');
  const panel = page.getByRole('region', { name: 'Planera nästa steg' });
  return {
    root,
    source,
    panel,
    start,
    kind: panel.getByLabel('Skapa som'),
    title: panel.getByLabel('Rubrik', { exact: true }),
  };
}

test('creates only a confirmed private task from a wheel step and leaves history untouched', async ({
  page,
  system,
}) => {
  const base = system.url;
  const actor = await login(page, base, 'step@example.test');
  const posts: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/api/workspaces/'))
      posts.push(req.postData()!);
  });
  const { root, source, panel, start, kind, title } = await openNextStep(
    page,
    base,
    actor.personalWorkspaceId,
  );
  await expect(kind).toBeFocused();
  await expect(panel).toContainText('Bara du');
  await kind.selectOption({ label: 'Uppgift' });
  await expect(title).toHaveValue('Ta en kvällspromenad');
  await title.fill('Kastas bort');
  await panel.getByRole('button', { name: 'Avbryt' }).press('Enter');
  await expect(start).toBeFocused();
  await start.press('Enter');
  await kind.selectOption({ label: 'Uppgift' });
  await expect(title).toHaveValue('Ta en kvällspromenad');
  await page.getByRole('button', { name: 'Fritid: 6 av 10' }).click();
  await expect(start).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'Återhämtning: 4 av 10' }).click();
  await start.press('Enter');
  await kind.selectOption({ label: 'Uppgift' });
  await title.fill('  ');
  const submit = panel.getByRole('button', { name: 'Skapa uppgift' });
  await expect(submit).toBeDisabled();
  await title.fill('Promenera på tisdag');
  expect(posts).toEqual([]);
  await submit.press('Enter');
  const destination = panel.getByRole('link', { name: 'Öppna uppgifter' });
  await expect(destination).toBeFocused();
  await destination.press('Enter');
  await expect(
    page.getByRole('article', { name: 'Promenera på tisdag' }),
  ).toBeVisible();
  expect(posts.map((p) => JSON.parse(p))).toEqual([
    { title: 'Promenera på tisdag' },
  ]);
  expect(
    (await (await page.request.get(base + root + '/assessments')).json())
      .assessments,
  ).toEqual([source]);
});

test('requires a separate group choice for a wheel goal and never imports the other notes', async ({
  page,
  system,
}, info) => {
  const base = system.url;
  const actor = await login(page, base, 'together@example.test');
  const group = await command(page, base, '/api/groups', { name: 'Hemma' });
  const { workspaceId } = await (
    await page.request.get(base + '/api/groups/' + group.id)
  ).json();
  const { panel, kind, title, root } = await openNextStep(
    page,
    base,
    workspaceId,
    'En lång text '.repeat(10),
  );
  await kind.selectOption({ label: 'Mål' });
  await expect(panel).toContainText('Hemma');
  await expect(panel).toContainText('80 tecken');
  const confirm = panel.getByRole('checkbox', { name: /Dela/ });
  await expect(confirm).not.toBeChecked();
  const submit = panel.getByRole('button', { name: 'Skapa mål' });
  await title.fill('Ge plats åt vila');
  await expect(submit).toBeDisabled();
  await confirm.check();
  await kind.selectOption({ label: 'Uppgift' });
  await expect(confirm).not.toBeChecked();
  await kind.selectOption({ label: 'Mål' });
  await expect(submit).toBeDisabled();
  await confirm.check();
  await panel.screenshot({ path: info.outputPath('group-action.png') });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .include('section[aria-label="Planera nästa steg"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await submit.press('Enter');
  await panel.getByRole('link', { name: 'Öppna mål' }).click();
  await expect(
    page.getByRole('article', { name: 'Ge plats åt vila' }),
  ).toBeVisible();
  const goals = await (await page.request.get(base + root + '/goals')).json();
  expect(goals.goals).toMatchObject([
    {
      title: 'Ge plats åt vila',
      description: '',
      motivation: '',
      type: 'qualitative',
      status: 'planned',
      areaId: null,
    },
  ]);
  expect(
    (
      await (
        await page.request.get(
          base + '/api/workspaces/' + actor.personalWorkspaceId + '/goals',
        )
      ).json()
    ).goals,
  ).toEqual([]);
});

test('appends a wheel priority after reviewing a concurrent change without replacing the week', async ({
  page,
  system,
}) => {
  const base = system.url;
  const actor = await login(page, base, 'weekly-step@example.test');
  const { root, kind, title, panel } = await openNextStep(
    page,
    base,
    actor.personalWorkspaceId,
  );
  const { currentWeek } = await (
    await page.request.get(base + root + '/weekly/context')
  ).json();
  const path = root + '/weekly/' + currentWeek;
  await kind.selectOption({ label: 'Veckoprioritering' });
  const submit = panel.getByRole('button', { name: 'Lägg till prioritering' });
  await expect(panel).toContainText(currentWeek);
  await expect(submit).toBeEnabled();
  const existing = {
    id: crypto.randomUUID(),
    title: 'Vara tillsammans',
    why: 'Ledig helg',
    areaId: null,
    roleId: null,
    valueId: null,
    goalId: null,
  };
  await command(page, base, path, {
    expectedVersion: 0,
    reflection: 'Förra veckan',
    focus: 'Lugn',
    recovery: 'Sömn',
    priorities: [existing],
  });
  await title.fill('Gå ut en stund');
  await submit.click();
  await expect(panel.getByRole('alert')).toContainText('ändrats');
  await panel.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(panel).toContainText('Vara tillsammans');
  await expect(title).toHaveValue('Gå ut en stund');
  await submit.press('Enter');
  await panel.getByRole('link', { name: 'Öppna veckoplanering' }).click();
  await expect(page).toHaveURL(
    base + '/workspaces/' + actor.personalWorkspaceId + '/week/' + currentWeek,
  );
  await expect(
    page.getByRole('article', { name: 'Gå ut en stund' }),
  ).toBeVisible();
  expect(
    (await (await page.request.get(base + path)).json()).plan,
  ).toMatchObject({
    version: 2,
    reflection: 'Förra veckan',
    focus: 'Lugn',
    recovery: 'Sömn',
    priorities: [existing, { title: 'Gå ut en stund', why: '' }],
  });
});

test('blocks a wheel priority when all seven places are taken, even after retrying a failed read', async ({
  page,
  system,
}) => {
  const base = system.url;
  const actor = await login(page, base, 'full@example.test');
  const { root, kind, panel } = await openNextStep(
    page,
    base,
    actor.personalWorkspaceId,
  );
  const { currentWeek } = await (
    await page.request.get(base + root + '/weekly/context')
  ).json();
  const path = root + '/weekly/' + currentWeek;
  const priorities = Array.from({ length: 7 }, (_, i) => ({
    id: crypto.randomUUID(),
    title: 'Plats ' + i,
    why: '',
    areaId: null,
    roleId: null,
    valueId: null,
    goalId: null,
  }));
  await command(page, base, path, {
    expectedVersion: 0,
    reflection: '',
    focus: '',
    recovery: '',
    priorities,
  });
  await page.route(
    '**' + path,
    (r) => r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await kind.selectOption({ label: 'Veckoprioritering' });
  await panel.getByRole('button', { name: 'Försök igen' }).click();
  await expect(panel).toContainText('redan sju prioriteringar');
  await expect(
    panel.getByRole('button', { name: 'Lägg till prioritering' }),
  ).toBeDisabled();
  await panel.getByRole('link', { name: 'Öppna veckoplanering' }).click();
  await expect(page.getByRole('article', { name: 'Plats 6' })).toBeVisible();
});

test('clears the group wheel step and source when the week read discovers lost access', async ({
  page,
  system,
  browser,
}) => {
  const base = system.url;
  const owner = await browser.newPage();
  try {
    await login(owner, base, 'owner@example.test');
    const reader = await login(page, base, 'writer@example.test');
    const group = await command(owner, base, '/api/groups', { name: 'Hemma' });
    const invite = await command(
      owner,
      base,
      '/api/groups/' + group.id + '/invitations',
      { email: 'writer@example.test' },
    );
    await command(
      page,
      base,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const { workspaceId } = await (
      await page.request.get(base + '/api/groups/' + group.id)
    ).json();
    const { kind, title, panel } = await openNextStep(page, base, workspaceId);
    await kind.selectOption({ label: 'Uppgift' });
    await title.fill('Ett utkast');
    await command(
      owner,
      base,
      '/api/groups/' + group.id + '/members/' + reader.id,
      {},
      'DELETE',
    );
    await kind.selectOption({ label: 'Veckoprioritering' });
    await expect(page.getByRole('alert')).toContainText(
      'Arbetsytan är inte tillgänglig.',
    );
    await expect(panel).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('Endast i livshjulet');
    await expect(
      page.getByRole('textbox', { name: 'Rubrik', exact: true }),
    ).toHaveCount(0);
  } finally {
    await owner.close();
  }
});

test('sends a wheel step once when a successful task response is lost and offers verification', async ({
  page,
  system,
}) => {
  const base = system.url;
  const actor = await login(page, base, 'lost@example.test');
  const { root, kind, panel } = await openNextStep(
    page,
    base,
    actor.personalWorkspaceId,
  );
  await kind.selectOption({ label: 'Uppgift' });
  await page.route(
    '**' + root + '/tasks',
    async (route) => {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort();
    },
    { times: 1 },
  );
  const save = panel.getByRole('button', { name: 'Skapa uppgift' });
  await save.click();
  await expect(panel.getByRole('alert')).toContainText('Kontrollera');
  await expect(save).toBeDisabled();
  await panel.getByRole('link', { name: 'Öppna uppgifter' }).click();
  await expect(
    page.getByRole('article', { name: 'Ta en kvällspromenad' }),
  ).toHaveCount(1);
});
