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

test('plans independent years with qualitative, numeric and milestone goals and keeps conflicting drafts', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'annual@example.test');
  const root = '/workspaces/' + user.personalWorkspaceId;
  await page.goto(system.url + root + '/year/2027');
  await expect(
    page.getByRole('heading', { name: 'Årsplan 2027', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Skapa årsplan' }).click();
  await page.getByLabel('Årets tema', { exact: true }).fill('Ett lugnare år');
  await page.getByLabel('Vision för året').fill('Tid för det viktiga');
  await page.getByRole('button', { name: 'Spara årsplan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Ett lugnare år', exact: true }),
  ).toBeVisible();
  for (const [type, title] of [
    ['qualitative', 'Mer närvaro'],
    ['numeric', 'Mindre restid'],
    ['milestone', 'Bygga tillsammans'],
  ]) {
    await page.getByRole('button', { name: 'Nytt mål' }).click();
    await page.getByLabel('Måltyp').selectOption(type!);
    await page.getByLabel('Målets namn').fill(title!);
    if (type === 'numeric') {
      await page.getByLabel('Utgångsvärde').fill('100');
      await page.getByLabel('Nuvarande värde').fill('75,5');
      await page.getByLabel('Målvärde', { exact: true }).fill('50');
      await page.getByLabel('Enhet').fill('minuter');
    }
    await page.getByRole('button', { name: 'Spara mål' }).click();
    await expect(
      page.getByRole('article', { name: title!, exact: true }),
    ).toBeVisible();
    await page
      .getByRole('article', { name: title!, exact: true })
      .getByRole('button', { name: 'Koppla till året' })
      .click();
  }
  await expect(
    page.getByRole('article', { name: 'Mindre restid', exact: true }),
  ).toContainText('49 %');
  await page.getByRole('button', { name: 'Redigera årsplan' }).click();
  await page.getByLabel('Årets tema', { exact: true }).fill('Mitt utkast');
  const endpoint =
    '/api/workspaces/' + user.personalWorkspaceId + '/plans/2027';
  const fresh = (await (await page.request.get(system.url + endpoint)).json())
    .plan;
  await command(page, system.url, endpoint + '/edit', {
    ...fresh,
    theme: 'En annan flik',
    expectedVersion: fresh.version,
  });
  await page.getByRole('button', { name: 'Spara årsplan' }).click();
  await expect(page.getByRole('alert')).toContainText('ändrats');
  await expect(page.getByLabel('Årets tema', { exact: true })).toHaveValue(
    'Mitt utkast',
  );
  await page.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(page.getByLabel('Årets tema', { exact: true })).toHaveValue(
    'En annan flik',
  );
  await page.getByRole('button', { name: 'Avbryt', exact: true }).click();
  await page.getByLabel('Välj år').fill('2028');
  await page.getByRole('button', { name: 'Visa år', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Årsplan 2028', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('En annan flik', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Skapa årsplan' }).click();
  await page.getByLabel('Årets tema', { exact: true }).fill('Nytt år');
  await page.getByRole('button', { name: 'Spara årsplan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Nytt år', exact: true }),
  ).toBeVisible();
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
      path: info.outputPath('annual-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
});
