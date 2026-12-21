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

test('copies checklist templates independently and follows real project, goal and overview counts', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url, 'templates@example.test'),
    w = user.personalWorkspaceId,
    p = '/api/workspaces/' + w;
  const goal = await command(page, system.url, p + '/goals', {
    type: 'qualitative',
    title: 'Tid tillsammans',
    description: '',
    motivation: '',
    progressNote: '',
    areaId: null,
    status: 'planned',
    baseline: null,
    current: null,
    target: null,
    unit: '',
  });
  const project = await command(page, system.url, p + '/projects', {
    title: 'Vår helg',
    goalId: goal.id,
  });
  await command(page, system.url, p + '/tasks', {
    title: 'Första resan',
    projectId: project.id,
    goalId: goal.id,
    checklist: [{ id: crypto.randomUUID(), text: 'Egen punkt', done: false }],
  });
  await command(page, system.url, p + '/tasks', {
    title: 'Andra resan',
    projectId: project.id,
    goalId: goal.id,
  });
  await command(page, system.url, p + '/tasks', {
    title: 'Utanför projektet',
    dueDate: '2000-01-01',
  });
  await page.goto(system.url + '/workspaces/' + w + '/tasks');
  await page.getByRole('button', { name: 'Ny checklistmall' }).click();
  await page.getByLabel('Mallens namn').fill('Packlista');
  await page.getByLabel('Punkter, en per rad').fill('Packa\nBiljetter');
  await page.getByRole('button', { name: 'Spara mall' }).click();
  const first = page.getByRole('article', {
      name: 'Första resan',
      exact: true,
    }),
    second = page.getByRole('article', { name: 'Andra resan', exact: true }),
    template = page.getByRole('article', { name: 'Packlista', exact: true });
  await first
    .getByLabel('Checklistmall', { exact: true })
    .selectOption({ label: 'Packlista' });
  await first.getByRole('button', { name: 'Lägg till från mall' }).click();
  await expect(
    first.getByRole('checkbox', { name: 'Egen punkt', exact: true }),
  ).toBeVisible();
  await first.getByRole('checkbox', { name: 'Packa', exact: true }).check();
  await template.getByRole('button', { name: 'Redigera mall' }).click();
  await page.getByLabel('Punkter, en per rad').fill('Solskydd');
  await page.getByRole('button', { name: 'Spara mall' }).click();
  await expect(
    first.getByRole('checkbox', { name: 'Packa', exact: true }),
  ).toBeChecked();
  await expect(
    first.getByRole('checkbox', { name: 'Solskydd', exact: true }),
  ).toHaveCount(0);
  await second
    .getByLabel('Checklistmall', { exact: true })
    .selectOption({ label: 'Packlista' });
  await second.getByRole('button', { name: 'Lägg till från mall' }).click();
  await expect(
    second.getByRole('checkbox', { name: 'Solskydd', exact: true }),
  ).toBeVisible();
  await template.getByRole('button', { name: 'Arkivera mall' }).click();
  await expect(
    first.getByRole('checkbox', { name: 'Packa', exact: true }),
  ).toBeChecked();
  await expect(first.getByLabel('Checklistmall', { exact: true })).toHaveCount(
    0,
  );
  await page.getByLabel('Visa arkiverade mallar').check();
  await template.getByRole('button', { name: 'Återställ mall' }).click();
  await first.getByRole('button', { name: 'Markera klar' }).click();
  await second.getByRole('button', { name: 'Redigera uppgift' }).click();
  await page.getByLabel('Status', { exact: true }).selectOption('paused');
  await page.getByRole('button', { name: 'Spara uppgift' }).click();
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
      path: info.outputPath('templates-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
  await page.getByRole('link', { name: 'Projekt', exact: true }).click();
  await page.getByRole('link', { name: 'Öppna projekt' }).click();
  await expect(
    page.getByRole('article', { name: 'Vår helg', exact: true }),
  ).toContainText('1 av 1 uppgifter klara · 1 pausade');
  await page.getByRole('link', { name: 'Visa projektets uppgifter' }).click();
  await expect(first).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Utanför projektet', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Mål', exact: true }).click();
  await page
    .getByRole('article', { name: 'Tid tillsammans', exact: true })
    .getByRole('link', { name: 'Visa kopplade uppgifter' })
    .click();
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Utanför projektet', exact: true }),
  ).toHaveCount(0);
  await page.goto(system.url + '/overview/' + w);
  const summary = page.getByRole('region', {
    name: 'Uppgifter och projekt',
    exact: true,
  });
  await expect(summary).toContainText('Inkorg: 1');
  await expect(summary).toContainText('Öppna: 1');
  await expect(summary).toContainText('Passerat datum: 1');
  await summary.getByRole('link', { name: 'Vår helg', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Vår helg', level: 1 }),
  ).toBeVisible();
});
