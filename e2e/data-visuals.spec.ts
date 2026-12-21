import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
async function post(page: Page, base: string, path: string, body: unknown) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const result = await page.request.post(base + path, {
    data: body,
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
  });
  expect(result.ok()).toBe(true);
  return result.json();
}
test('visual overview handles an empty workspace, then hides cached goals during revalidation and denial', async ({
  page,
  system,
}) => {
  await post(page, system.url, '/api/development/accounts', {
    email: 'visuals@example.test',
    displayName: 'Visual Demo',
  });
  await post(page, system.url, '/api/onboarding', {});
  const user = (
    await (await page.request.get(system.url + '/api/session')).json()
  ).user;
  const root = '/api/workspaces/' + user.personalWorkspaceId;
  await page.goto(system.url + '/overview/' + user.personalWorkspaceId);
  await expect(
    page.getByText('Här får dina aktiva mål ta plats.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Skapa en årsplan för att se årets milstolpar här.', {
      exact: true,
    }),
  ).toBeVisible();
  await post(page, system.url, root + '/goals', {
    type: 'numeric',
    title: 'Privat mål i diagram',
    description: '',
    motivation: '',
    progressNote: '',
    areaId: null,
    status: 'in_progress',
    baseline: '0',
    current: '5',
    target: '10',
    unit: 'steg',
  });
  await page.reload();
  await expect(
    page.getByRole('img', { name: 'Privat mål i diagram: 50 %' }),
  ).toBeVisible();
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((r) => {
      release = r;
    }),
    arrived = new Promise<void>((r) => {
      started = r;
    });
  await page.route('**' + root + '/goals', async (route) => {
    started();
    await gate;
    await route
      .fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'FORBIDDEN' }),
      })
      .catch(() => {});
  });
  try {
    await page.evaluate(() =>
      window.dispatchEvent(new Event('visibilitychange')),
    );
    await arrived;
    await expect(
      page.getByRole('img', { name: 'Privat mål i diagram: 50 %' }),
    ).toHaveCount(0);
  } finally {
    release();
  }
  await expect(
    page.getByRole('img', { name: 'Privat mål i diagram: 50 %' }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Privat mål i diagram', { exact: true }),
  ).toHaveCount(0);
});
