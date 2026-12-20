import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
async function register(page: Page, email: string, name: string) {
  await expect(
    page.getByRole('heading', { name: 'Lokalt testkonto' }),
  ).toBeVisible();
  await page.getByLabel('Namn').fill(name);
  await page.getByLabel('E-post för testkonto').fill(email);
  await page.getByRole('button', { name: 'Fortsätt med testkonto' }).click();
  await expect(
    page.getByRole('heading', { name: 'Välkommen till Kompass' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Hoppa över' }).click();
}
test('two accounts join a group, revoke invitations, transfer ownership and leave with private workspaces intact', async ({
  page,
  browser,
  system,
}, testInfo) => {
  const second = await browser.newContext({
    viewport: testInfo.project.use.viewport ?? null,
  });
  const member = await second.newPage();
  try {
    await page.goto(system.url + '/account');
    await register(page, 'alex@example.test', 'Alex');
    await expect(
      page.getByRole('heading', { name: 'Dina grupper' }),
    ).toBeVisible();
    await page.getByLabel('Gruppens namn').fill('Vännerna');
    await page.getByRole('button', { name: 'Skapa grupp' }).click();
    await expect(
      page.getByRole('heading', { name: 'Vännerna', exact: true }),
    ).toBeVisible();
    const groupUrl = page.url();
    await page.getByLabel('Mottagarens e-post').fill('bea@example.test');
    await page.getByRole('button', { name: 'Skapa inbjudningslänk' }).click();
    const link = await page
      .getByLabel('Inbjudningslänk', { exact: true })
      .inputValue();
    await member.goto(link);
    await member
      .getByRole('link', { name: 'Logga in eller skapa konto' })
      .click();
    await register(member, 'bea@example.test', 'Bea');
    await expect(
      member.getByRole('heading', { name: 'Gå med i Vännerna' }),
    ).toBeVisible();
    await member.getByRole('button', { name: 'Acceptera inbjudan' }).focus();
    await member.keyboard.press('Enter');
    await expect(
      member.getByRole('heading', { name: 'Vännerna', exact: true }),
    ).toBeVisible();
    await expect(
      member.getByRole('button', { name: 'Skapa inbjudningslänk' }),
    ).toHaveCount(0);
    await expect(member.getByText('alex@example.test')).toHaveCount(0);
    await page.reload();
    await page.getByLabel('Mottagarens e-post').fill('cy@example.test');
    await page.getByRole('button', { name: 'Skapa inbjudningslänk' }).click();
    await page
      .getByRole('button', { name: 'Återkalla inbjudan till cy@example.test' })
      .click();
    await expect(
      page.getByRole('button', {
        name: 'Återkalla inbjudan till cy@example.test',
      }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Ta bort Bea' }).click();
    await expect(page.getByRole('button', { name: 'Ta bort Bea' })).toHaveCount(
      0,
    );
    await member.reload();
    await expect(member.getByRole('alert')).toContainText(
      'Du har inte tillgång',
    );
    await expect(
      member.getByRole('heading', { name: 'Vännerna', exact: true }),
    ).toHaveCount(0);
    await page.getByLabel('Mottagarens e-post').fill('bea@example.test');
    await page.getByRole('button', { name: 'Skapa inbjudningslänk' }).click();
    await member.goto(
      await page.getByLabel('Inbjudningslänk', { exact: true }).inputValue(),
    );
    await member.getByRole('button', { name: 'Acceptera inbjudan' }).click();
    await expect(
      member.getByRole('heading', { name: 'Vännerna', exact: true }),
    ).toBeVisible();
    await page.reload();
    await page
      .getByRole('button', { name: 'Överlåt ägarskap till Bea' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Lämna gruppen' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Lämna gruppen' }).click();
    await expect(
      page.getByRole('heading', { name: 'Dina grupper' }),
    ).toBeVisible();
    await page.goto(groupUrl);
    await expect(page.getByRole('alert')).toContainText('Du har inte tillgång');
    await member.reload();
    await expect(member.getByText('Du är gruppägare.')).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      await member.emulateMedia({ colorScheme });
      expect(
        (
          await new AxeBuilder({ page: member })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
      expect(
        await member.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await member.screenshot({
        path: testInfo.outputPath('group-' + colorScheme + '.png'),
        fullPage: true,
      });
    }
    await member.getByRole('button', { name: 'Logga ut' }).click();
    await expect(
      member.getByRole('heading', { name: 'Lokalt testkonto' }),
    ).toBeVisible();
    await member.goto(groupUrl);
    await expect(
      member.getByRole('link', { name: 'Logga in eller skapa konto' }),
    ).toBeVisible();
    await expect(member.getByText('Bea', { exact: true })).toHaveCount(0);
  } finally {
    await second.close();
  }
});
