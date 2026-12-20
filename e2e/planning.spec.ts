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
