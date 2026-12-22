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
test('switches personal, group and combined contexts with keyboard, history and accessible real metadata', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'alex@example.test');
  for (let i = 0; i < 2; i++)
    await command(page, system.url, '/api/groups', { name: 'Vännerna' });
  const data = (
    await (await page.request.get(system.url + '/api/overview')).json()
  ).workspaces as { id: string; kind: string }[];
  const group = data.find((w) => w.kind === 'group')!;
  await page.goto(system.url + '/overview');
  await expect(
    page.getByRole('heading', { name: 'Samlad översikt', level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(3);
  const select = page.getByRole('combobox', { name: 'Visa arbetsyta' });
  expect(new Set(await select.locator('option').allTextContents()).size).toBe(
    4,
  );
  await select.focus();
  // Native type-ahead also works when headless macOS does not expose the OS popup.
  await page.keyboard.press('m');
  await expect(page).toHaveURL(
    system.url + '/overview/' + user.personalWorkspaceId,
  );
  await expect(
    page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
  ).toBeVisible();
  await expect(select).toBeFocused();
  await expect(page.getByRole('article')).toHaveCount(1);
  await select.selectOption(group.id);
  await expect(
    page.getByRole('heading', { name: 'Vännerna', level: 1 }),
  ).toBeVisible();
  await page.reload();
  await expect(select).toHaveValue(group.id);
  await page.goBack();
  await expect(select).toHaveValue(user.personalWorkspaceId);
  await page.goForward();
  await expect(select).toHaveValue(group.id);
  await expect(select).toHaveAttribute('aria-busy', 'false');
  await select.focus();
  await page.keyboard.press('s');
  await expect(
    page.getByRole('heading', { name: 'Samlad översikt', level: 1 }),
  ).toBeVisible();
  await expect(select).toBeFocused();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.getByRole('article')).toHaveCount(3);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('overview-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});
test('ignores a delayed old context and clears revoked workspace labels on denial', async ({
  page,
  browser,
  system,
}) => {
  const other = await browser.newContext();
  const owner = await other.newPage();
  let release: () => void = () => {};
  try {
    const user = await login(page, system.url, 'alex@example.test');
    await login(owner, system.url, 'bea@example.test');
    const group = await command(owner, system.url, '/api/groups', {
      name: 'Tidigare grupp',
    });
    const invitation = await command(
      owner,
      system.url,
      `/api/groups/${group.id}/invitations`,
      { email: 'alex@example.test' },
    );
    await command(
      page,
      system.url,
      `/api/invitations/${new URL(invitation.url).pathname.split('/').pop()}/accept`,
      {},
    );
    const detail = await (
      await page.request.get(system.url + '/api/groups/' + group.id)
    ).json();
    await page.goto(system.url + '/overview');
    const select = page.getByRole('combobox', { name: 'Visa arbetsyta' });
    await expect(select).toBeVisible();
    let started!: () => void;
    const arrived = new Promise<void>((resolve) => {
      started = resolve;
    });
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/overview/' + detail.workspaceId, async (route) => {
      const response = await route.fetch();
      started();
      await delayed;
      await route.fulfill({ response }).catch(() => {});
    });
    await select.selectOption(detail.workspaceId);
    await arrived;
    await expect(page.getByRole('article')).toHaveCount(0);
    await select.selectOption(user.personalWorkspaceId);
    await expect(
      page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
    ).toBeVisible();
    release();
    await page.unroute('**/api/overview/' + detail.workspaceId);
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByRole('article')).not.toContainText('Tidigare grupp');
    await command(
      owner,
      system.url,
      `/api/groups/${group.id}/members/${user.id}`,
      {},
      'DELETE',
    );
    await select.selectOption(detail.workspaceId);
    await expect(page.getByRole('alert')).toContainText(
      'Du har inte tillgång till den här arbetsytan',
    );
    await expect(
      page.getByText('Tidigare grupp', { exact: false }),
    ).toHaveCount(0);
    await expect(page.getByRole('article')).toHaveCount(0);
    await page.getByRole('link', { name: 'Till samlad översikt' }).click();
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(
      page.getByRole('option', { name: 'Tidigare grupp' }),
    ).toHaveCount(0);
  } finally {
    release();
    await other.close();
  }
});
test('preserves a signed-out overview deep link and offers retry after a projection outage', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url, 'alex@example.test');
  await command(page, system.url, '/auth/logout', {});
  await page.goto(system.url + '/overview/' + user.personalWorkspaceId);
  await page.getByRole('link', { name: 'Logga in eller skapa konto' }).click();
  await page.getByLabel('Namn').fill('Alex');
  await page.getByLabel('E-post för testkonto').fill('alex@example.test');
  await page.getByRole('button', { name: 'Fortsätt med testkonto' }).click();
  await expect(page).toHaveURL(
    system.url + '/overview/' + user.personalWorkspaceId,
  );
  await expect(
    page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
  ).toBeVisible();
  await page.route('**/api/overview/**', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'UNAVAILABLE' }),
    }),
  );
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Det gick inte');
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.unroute('**/api/overview/**');
  await page.getByRole('button', { name: 'Försök igen' }).click();
  await expect(
    page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
  ).toBeVisible();
});

test('does not present a cached workspace as authorized while offline', async ({
  page,
  context,
  system,
}) => {
  const user = await login(page, system.url, 'alex@example.test');
  await command(page, system.url, '/api/groups', { name: 'Offlinegruppen' });
  const data = (
    await (await page.request.get(system.url + '/api/overview')).json()
  ).workspaces as { id: string; kind: string }[];
  const group = data.find((w) => w.kind === 'group')!;
  await page.goto(system.url + '/overview/' + group.id);
  await expect(
    page.getByRole('heading', { name: 'Offlinegruppen', level: 1 }),
  ).toBeVisible();
  const select = page.getByRole('combobox', { name: 'Visa arbetsyta' });
  await select.selectOption(user.personalWorkspaceId);
  await expect(
    page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
  ).toBeVisible();
  await context.setOffline(true);
  try {
    await select.selectOption(group.id);
    await expect(page.getByRole('alert')).toContainText('Det gick inte');
    await expect(page.getByRole('article')).toHaveCount(0);
    await expect(page.getByRole('combobox')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Försök igen' }),
    ).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  // The session boundary automatically revalidates when the browser reconnects.
  await expect(
    page.getByRole('heading', { name: 'Offlinegruppen', level: 1 }),
  ).toBeVisible();
});
test('refreshes selector membership when switching between specific workspaces', async ({
  page,
  browser,
  system,
}) => {
  const other = await browser.newContext();
  const owner = await other.newPage();
  try {
    const user = await login(page, system.url, 'alex@example.test');
    await login(owner, system.url, 'bea@example.test');
    const group = await command(owner, system.url, '/api/groups', {
      name: 'Borttagen grupp',
    });
    const invitation = await command(
      owner,
      system.url,
      `/api/groups/${group.id}/invitations`,
      { email: 'alex@example.test' },
    );
    await command(
      page,
      system.url,
      `/api/invitations/${new URL(invitation.url).pathname.split('/').pop()}/accept`,
      {},
    );
    const detail = await (
      await page.request.get(system.url + '/api/groups/' + group.id)
    ).json();
    await page.goto(system.url + '/overview/' + detail.workspaceId);
    await expect(
      page.getByRole('heading', { name: 'Borttagen grupp', level: 1 }),
    ).toBeVisible();
    await command(
      owner,
      system.url,
      `/api/groups/${group.id}/members/${user.id}`,
      {},
      'DELETE',
    );
    const select = page.getByRole('combobox', { name: 'Visa arbetsyta' });
    await select.focus();
    await page.keyboard.press('m');
    await expect(
      page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole('option', { name: 'Borttagen grupp' }),
    ).toHaveCount(0);
    await expect(
      page.getByText('Borttagen grupp', { exact: false }),
    ).toHaveCount(0);
    await expect(select).toBeFocused();
  } finally {
    await other.close();
  }
});

test('keeps a single checklist and food panel when revisiting cached workspaces', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'merge@example.test');
  const g = await command(page, system.url, '/api/groups', { name: 'Hemma' });
  const id = (
    await (await page.request.get(system.url + '/api/groups/' + g.id)).json()
  ).workspaceId;
  await command(
    page,
    system.url,
    '/api/workspaces/' + u.personalWorkspaceId + '/tasks',
    { title: 'Bara min uppgift' },
  );
  await page.goto(system.url + '/overview/' + id);
  const select = page.getByRole('combobox', { name: 'Visa arbetsyta' });
  const list = page.getByRole('region', { name: 'Checklista', exact: true });
  const food = page.getByRole('region', { name: 'Mat & inköp', exact: true });
  const task = list.getByLabel('Ny uppgift', { exact: true });
  const grocery = food.getByLabel('Vara', { exact: true });
  await expect(task).toBeVisible();
  await expect(grocery).toBeVisible();
  await select.selectOption(u.personalWorkspaceId);
  await expect(
    list.getByText('Bara min uppgift', { exact: true }),
  ).toBeVisible();
  await task.fill('Mitt utkast');
  await grocery.fill('Min vara');
  await select.selectOption(id);
  await expect(
    page.getByRole('heading', { name: 'Hemma', level: 1 }),
  ).toBeVisible();
  await expect(list).toHaveCount(1);
  await expect(food).toHaveCount(1);
  await expect(list.getByText('Bara min uppgift', { exact: true })).toHaveCount(
    0,
  );
  await expect(task).toHaveValue('');
  await expect(grocery).toHaveValue('');
  await select.selectOption(u.personalWorkspaceId);
  await expect(
    list.getByText('Bara min uppgift', { exact: true }),
  ).toBeVisible();
  await expect(list).toHaveCount(1);
  await expect(food).toHaveCount(1);
  await expect(task).toHaveValue('');
  await expect(grocery).toHaveValue('');
});
