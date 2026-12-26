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

test('saves household roles, resumes across accounts and withdraws a single weekly answer', async ({
  page,
  browser,
  system,
}) => {
  const u = await login(page, system.url, 'alexride@example.test');
  const guest = await browser.newPage();
  try {
    const b = await login(guest, system.url, 'bearide@example.test');
    const g = await command(page, system.url, '/api/groups', { name: 'Hemma' });
    const invite = await command(
      page,
      system.url,
      '/api/groups/' + g.id + '/invitations',
      { email: 'bearide@example.test' },
    );
    await command(
      guest,
      system.url,
      '/api/invitations/' +
        new URL(invite.url).pathname.split('/').pop() +
        '/accept',
      {},
    );
    const w = (
      await (await page.request.get(system.url + '/api/overview')).json()
    ).workspaces.find((x: { kind: string }) => x.kind === 'group').id;
    const base = system.url + '/workspaces/' + w;
    await page.goto(system.url + '/overview/' + w);
    if (
      await page.getByRole('button', { name: 'Meny', exact: true }).isVisible()
    )
      await page.getByRole('button', { name: 'Meny', exact: true }).click();
    await page
      .getByRole('link', { name: 'Ansvarsområden', exact: true })
      .first()
      .click({ timeout: 5000 });
    const btn = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await expect(
      page.getByRole('heading', { name: 'Ansvarsområden', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('Alexandra', { exact: true })).toHaveCount(0);
    await btn('Ändra Matinköp').click();
    await page.getByLabel('Ansvarig för alla delar').selectOption(u.id);
    await page.getByLabel('Dela upp ansvaret').check();
    await page.getByLabel('Utförande', { exact: true }).selectOption(b.id);
    await btn('Spara område').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await btn('Balans').click();
    await btn('Utförande · bearide 1 område').click();
    await expect(page.getByRole('dialog')).toContainText('Matinköp');
    await page.keyboard.press('Escape');
    await btn('Områden').click();
    await btn('Gå igenom tillsammans').click();
    await btn('Starta genomgång').click();
    await btn('Nästa område').click();
    await btn('Pausa').click();
    await expect(btn('Fortsätt genomgången')).toBeVisible();
    await guest.goto(base + '/responsibilities');
    await guest.getByRole('button', { name: 'Fortsätt genomgången' }).click();
    await expect(guest.getByRole('dialog')).toContainText(
      'Barnens vinterkläder',
    );
    await btn('Veckoplanering').click();
    await page
      .getByLabel('Ansvarsområde', { exact: true })
      .selectOption('food');
    await btn('Planera ett område').click();
    await expect(page.locator('input[name="title"]')).toHaveValue('Matinköp');
    await expect(page.getByRole('checkbox', { name: 'bearide' })).toBeChecked();
    await btn('Spara händelse').click();
    await expect(page.getByText('Veckoplanen är uppdaterad.')).toBeVisible();
    await page
      .getByRole('link', { name: 'Öppna kalendern', exact: true })
      .click();
    await expect(
      page.getByText('Matinköp', { exact: true }).first(),
    ).toBeVisible();
    await page.goto(base + '/responsibilities');
    await btn('Veckoreflektion').click();
    await page
      .getByRole('group', { name: 'Hur har din mentala belastning varit?' })
      .getByRole('radio', { name: /^5/ })
      .check();
    await page.getByLabel('Vad skulle hjälpa dig?').fill('Min egen anteckning');
    await page.getByLabel('Dela mental belastning med bearide').check();
    await btn('Spara reflektion').click();
    await expect(btn('Återkalla delning')).toBeVisible();
    await guest.goto(base + '/week');
    await expect(guest.getByText('Mental belastning · 5 av 5')).toBeVisible();
    await expect(guest.locator('body')).not.toContainText(
      'Min egen anteckning',
    );
    await btn('Återkalla delning').click();
    await expect(btn('Återkalla delning')).toHaveCount(0);
    await guest.reload();
    await expect(
      guest.getByRole('link', { name: 'Se över fördelningen' }).first(),
    ).toBeVisible();
    await expect(guest.locator('body')).not.toContainText(
      'Mental belastning · 5 av 5',
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
  } finally {
    await guest.close();
  }
});

test('keeps a stale editor open and reloads the household decision without overwriting it', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'ownership@example.test');
  const g = await command(page, system.url, '/api/groups', { name: 'Hemma' });
  const id = (
    await (await page.request.get(system.url + '/api/groups/' + g.id)).json()
  ).workspaceId;
  const path = '/workspaces/' + id + '/responsibilities';
  await page.goto(system.url + path);
  await page
    .getByRole('button', { name: 'Ändra Matinköp', exact: true })
    .click();
  await page.getByLabel('Ansvarig för alla delar').selectOption(u.id);
  const data = await (
    await page.request.get(system.url + '/api' + path)
  ).json();
  await command(page, system.url, '/api' + path, {
    kind: 'area',
    expectedVersion: 0,
    area: { ...data.board.areas[0], name: 'Handla på fredag' },
  });
  await page.getByRole('button', { name: 'Spara område' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText(
    'En annan ändring har sparats',
  );
  await expect(page.getByLabel('Ansvarig för alla delar')).toHaveValue(u.id);
  await dialog.getByRole('button', { name: 'Läs in på nytt' }).click();
  await expect(
    page.getByRole('button', { name: 'Ändra Handla på fredag' }),
  ).toBeVisible();
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/responsibilities',
  );
  await expect(
    page.getByText('Välj ett hushåll för att fördela ansvar tillsammans.'),
  ).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Handla på fredag');
});
