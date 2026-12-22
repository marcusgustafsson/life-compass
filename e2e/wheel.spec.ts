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

test('sets up and reorders areas, revises a sparse wheel and inspects a private overview', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'wheel@example.test');
  const url = system.url + '/workspaces/' + u.personalWorkspaceId + '/wheel';
  await page.goto(url);
  await page
    .getByRole('button', { name: 'Använd nio startområden' })
    .press('Enter');
  await page.getByText('Ordna livsområden', { exact: true }).click();
  await page.getByRole('button', { name: 'Flytta upp Parrelation' }).click();
  await page.getByRole('button', { name: 'Spara ordning' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Ordningen har sparats' }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Ny reflektion' }).click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Vinter');
  const choices = page.getByRole('checkbox');
  await expect(choices).toHaveCount(9);
  await expect(choices.first()).toHaveAccessibleName('Parrelation');
  for (const name of ['Parrelation', 'Familj', 'Karriär']) {
    await page.getByLabel(name, { exact: true }).check();
    const fieldset = page.getByRole('group', { name, exact: true });
    await fieldset.getByLabel('Betydelse (1–10)').fill('9');
    await fieldset.getByLabel('Önskat läge (1–10)').fill('8');
    if (name !== 'Familj')
      await fieldset
        .getByLabel('Nöjdhet (1–10)')
        .fill(name === 'Karriär' ? '6' : '3');
  }
  const relation = page.getByRole('group', {
    name: 'Parrelation',
    exact: true,
  });
  await relation.getByLabel('Vad fungerar bra?').fill('Vi äter ihop.');
  await relation.getByLabel('Möjligt nästa steg').fill('Välj en ledig kväll.');
  await page.getByRole('button', { name: 'Spara reflektion' }).click();
  const table = page.getByRole('table');
  await expect(
    table.getByRole('row').filter({ hasText: 'Familj' }),
  ).toContainText('—');
  await expect(page.getByText('Vi äter ihop.', { exact: false })).toBeVisible();
  const mode = page.getByLabel('Visa i diagrammet');
  await mode.selectOption('currentTarget');
  await expect(page.locator('svg[role=img] circle')).toHaveCount(5);
  await mode.selectOption('importance');
  await expect(page.locator('svg[role=img] circle')).toHaveCount(3);
  await mode.selectOption('currentTarget');
  await expect(
    page.getByRole('region', { name: 'Att fundera på' }),
  ).toContainText('Parrelation');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.getByLabel('Visa i diagrammet').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('wheel.png') });
  await page.getByRole('button', { name: 'Redigera som ny version' }).click();
  await expect(relation.getByLabel('Möjligt nästa steg')).toHaveValue(
    'Välj en ledig kväll.',
  );
  await relation.getByLabel('Nöjdhet (1–10)').fill('7');
  await page.getByLabel('Rubrik', { exact: true }).fill('Vinter igen');
  await page.getByRole('button', { name: 'Spara reflektion' }).click();
  await expect(
    page.getByLabel('Visa reflektion').locator('option'),
  ).toHaveCount(2);
  await expect(
    table.getByRole('row').filter({ hasText: 'Parrelation' }),
  ).toContainText('+4');
  await page.goto(system.url + '/overview/' + u.personalWorkspaceId);
  const summary = page.getByRole('region', { name: 'Senaste livshjulet' });
  await expect(summary).toContainText('Parrelation');
  await expect(summary).toContainText('7');
  await expect(summary).not.toContainText('ledig kväll');
  await expect(summary).not.toContainText('Vi äter ihop');
  await summary.getByRole('link').click();
  await expect(page).toHaveURL(url);
});

test('keeps unsaved notes until a changed area has been reviewed', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'draft@example.test');
  const root = '/workspaces/' + u.personalWorkspaceId;
  const area = await command(page, system.url, '/api' + root + '/compass', {
    kind: 'area',
    title: 'Vila',
  });
  await page.goto(system.url + root + '/wheel');
  await page.getByRole('button', { name: 'Ny reflektion' }).click();
  await page.getByLabel('Rubrik', { exact: true }).fill('Måndag');
  await page.getByLabel('Vila', { exact: true }).check();
  await page.getByLabel('Egna tankar').fill('Min egen text');
  await command(page, system.url, '/api' + root + '/compass/' + area.id, {
    ...area,
    expectedVersion: 1,
    title: 'Sömn',
  });
  await page.getByRole('button', { name: 'Spara reflektion' }).click();
  await expect(page.getByRole('alert')).toContainText('ändrats');
  await page.getByRole('button', { name: 'Hämta senaste version' }).click();
  await expect(page.getByLabel('Sömn', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Egna tankar')).toHaveValue('Min egen text');
  await page.getByRole('button', { name: 'Spara reflektion' }).click();
  await expect(page.getByRole('table')).toContainText('Sömn');
  await expect(page.getByRole('table')).not.toContainText('0');
  await expect(
    page.getByLabel('Visa reflektion').locator('option'),
  ).toHaveCount(1);
});
