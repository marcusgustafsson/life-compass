import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch();
const url = 'http://127.0.0.1:4179/beta';
try {
  const owner = await (
    await browser.newContext({ viewport: { width: 1280, height: 840 } })
  ).newPage();
  const partner = await (
    await browser.newContext({ viewport: { width: 360, height: 800 } })
  ).newPage();
  await owner.goto(url);
  await owner.getByRole('link', { name: 'Prova Ansvarsområden' }).click();
  await expect(
    owner.getByRole('heading', { name: 'Ansvarsområden', level: 1 }),
  ).toBeVisible();
  await owner.goBack();
  const workspaces = [];
  for (const [page, name] of [
    [owner, 'Alex'],
    [partner, 'Sam'],
  ] as const) {
    await page.goto(url);
    const wordmark = page.locator('header strong');
    await expect(wordmark).toHaveText('Samtid');
    await expect(wordmark).toHaveCSS('font-family', /sans-serif/);
    await expect(wordmark.locator('img')).toBeVisible();
    await page.getByLabel(name).check();
    await page.getByLabel(name).press('Tab');
    const card = page.getByRole('button').first();
    await expect(card).toBeFocused();
    await expect(card).toHaveCSS('outline-style', 'none');
    await expect(card).toHaveCSS('box-shadow', /4px 0px 0px 0px inset/);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const a11y = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    assert.deepEqual(
      a11y.violations.map((v) => v.id),
      [],
    );
    for (const [label, target] of [
      ['Gemensam kalender', 'Kalender'],
      ['Våra uppgifter', 'Checklista'],
      ['Ansvarsområden', 'Ansvarsområden'],
      ['Mina livsövningar', 'Guidade övningar'],
      ['Våra livsövningar', 'Guidade övningar'],
      ['Min relation', 'Vår relation'],
      ['Vårt relationshjul', 'Vår relation'],
    ] as const) {
      await page.goto(url);
      await page.getByLabel(name).check();
      await page.getByLabel(name).press('Tab');
      const card = page.getByRole('button').first();
      await expect(card).toBeFocused();
      await expect(card).toHaveCSS('outline-style', 'none');
      await expect(card).toHaveCSS('box-shadow', /4px 0px 0px 0px inset/);
      await page
        .getByRole('button', { name: new RegExp(label) })
        .press('Enter', { timeout: 3500 });
      await expect(
        page.getByRole('heading', { name: target, exact: true }).first(),
      ).toBeVisible({ timeout: 8000 });
      if (target === 'Ansvarsområden' && name === 'Sam')
        await expect(
          page
            .locator('main nav a[aria-current="page"]')
            .filter({ hasText: 'Ansvarsområden' }),
        ).toBeVisible();
      if (target === 'Kalender') workspaces.push(page.url().split('/')[4]);
      if (target === 'Guidade övningar' || target === 'Vår relation') {
        const shared = label.startsWith('Vår');
        assert.equal(page.url().split('/')[4] === workspaces[0], shared);
      }
      console.log(name, target, 'OK');
    }
    const session = await (
      await page.request.get('http://127.0.0.1:4179/api/session')
    ).json();
    assert.equal(session.user.email, name.toLowerCase() + '@beta.test');
    const invalid = await page.request.post(
      'http://127.0.0.1:4179/api/development/accounts',
      {
        headers: {
          origin: 'http://127.0.0.1:4179',
          'x-csrf-token': session.csrfToken,
        },
        data: { email: 'other@beta.test', displayName: 'Other' },
      },
    );
    assert.equal(invalid.status(), 403);
  }
  assert(workspaces[0] && workspaces[0] === workspaces[1]);
} finally {
  await browser.close();
}
