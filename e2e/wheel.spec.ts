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

test('offers one reflection question only from the selected workspace on the overview', async ({
  page,
  system,
}, info) => {
  const base = system.url;
  const u = await login(page, base, 'insights@example.test');
  const g = await command(page, base, '/api/groups', { name: 'Hemma' });
  const { workspaceId } = await (
    await page.request.get(base + '/api/groups/' + g.id)
  ).json();
  for (const id of [u.personalWorkspaceId, workspaceId]) {
    const root = '/api/workspaces/' + id;
    const entries = [];
    for (const title of [
      'A',
      id === workspaceId ? 'Vår fritid' : 'Min vila',
      'Övrigt',
    ]) {
      const area = await command(page, base, root + '/compass', {
        kind: 'area',
        title,
      });
      entries.push({
        areaId: area.id,
        importance: id === workspaceId ? 7 : 8,
        satisfaction: title === 'A' ? null : 5,
        target: 8,
        reflection: 'Dold anteckning',
      });
    }
    await command(page, base, root + '/assessments', {
      title: 'Dold rubrik',
      assessedOn: '2026-12-20',
      entries,
    });
  }
  const reads: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/assessments')) reads.push(new URL(r.url()).pathname);
  });
  await page.goto(base + '/overview/' + u.personalWorkspaceId);
  const summary = page.getByRole('region', { name: 'Senaste livshjulet' });
  const question = summary.getByRole('region', { name: 'Att fundera på' });
  await expect(summary).toContainText('Min vila');
  await expect(question).toContainText('Min vila');
  await expect(question).toContainText(
    'Vad skulle ge det här viktiga området mer plats?',
  );
  await expect(question).not.toContainText('Övrigt');
  await expect(summary).not.toContainText('Dold');
  const picker = page.getByRole('combobox', { name: 'Visa arbetsyta' });
  await picker.selectOption(workspaceId);
  await expect(question).toContainText('Vår fritid');
  await expect(question).toContainText(
    'Vilket litet steg skulle ta er närmare det läge ni önskar?',
  );
  await expect(summary).not.toContainText('Min vila');
  await expect(summary).not.toContainText('Dold');
  await summary.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('overview-question.png') });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .include('section[aria-label="Senaste livshjulet"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await picker.selectOption('all');
  await expect(
    page.getByRole('heading', { name: 'Samlad översikt', level: 1 }),
  ).toBeVisible();
  await expect(summary).toHaveCount(0);
  expect(reads).toEqual(
    [u.personalWorkspaceId, workspaceId].map(
      (id) => '/api/workspaces/' + id + '/assessments/latest',
    ),
  );
});
