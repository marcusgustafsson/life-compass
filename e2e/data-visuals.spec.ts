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

test('financial history reports a recoverable error next to the chart and exposes correctly nested values after retry', async ({
  page,
  system,
}) => {
  await post(page, system.url, '/api/development/accounts', {
    email: 'visual-history@example.test',
    displayName: 'Visual Demo',
  });
  await post(page, system.url, '/api/onboarding', {});
  const user = (
    await (await page.request.get(system.url + '/api/session')).json()
  ).user;
  const root = '/api/workspaces/' + user.personalWorkspaceId + '/finance';
  let failed = true;
  await page.route('**' + root + '/snapshots', (route) =>
    route.fulfill({
      status: failed ? 500 : 200,
      contentType: 'application/json',
      body: JSON.stringify(
        failed
          ? { code: 'UNAVAILABLE' }
          : {
              items: [
                {
                  id: '33333333-3333-4333-8333-333333333333',
                  workspaceId: user.personalWorkspaceId,
                  asOf: '2026-01-01',
                  recordedAt: '2026-01-01T10:00:00Z',
                  revision: 1,
                  authorName: 'Demo',
                  totals: [
                    {
                      currency: 'SEK',
                      assets: '12.34',
                      liabilities: '0.00',
                      net: '12.34',
                    },
                  ],
                },
              ],
              nextCursor: null,
            },
      ),
    }),
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/finance',
  );
  const chart = page.getByRole('region', {
    name: 'Ekonomin över tid',
    exact: true,
  });
  await expect(chart.getByRole('alert')).toBeVisible();
  await expect(chart.getByRole('status')).toHaveCount(0);
  failed = false;
  await chart.getByRole('button', { name: 'Försök igen', exact: true }).click();
  await expect(
    chart.getByRole('heading', { name: 'Ekonomin över tid', level: 2 }),
  ).toBeVisible();
  await expect(
    chart.getByRole('heading', { name: 'SEK', level: 3 }),
  ).toBeVisible();
  await expect(
    chart.getByRole('img', { name: 'Sparat netto i SEK' }),
  ).toBeVisible();
  await chart.getByText('Visa diagrammets värden', { exact: true }).click();
  await expect(chart.getByRole('listitem')).toContainText('12,34 SEK');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(
    chart.getByRole('img', { name: 'Sparat netto i SEK' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
