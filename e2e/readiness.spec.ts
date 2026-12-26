import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';
test('real connection, database interruption and keyboard recovery', async ({
  page,
  system,
}, testInfo) => {
  await page.goto(system.url);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Anslutningen fungerar');
  await system.setAvailable(false);
  await page.getByRole('button', { name: 'Kontrollera igen' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Det gick inte att ansluta just nu.',
  );
  await system.setAvailable(true);
  const retry = page.getByRole('button', { name: 'Försök igen' });
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Anslutningen fungerar');
  await expect(
    page.getByRole('button', { name: 'Kontrollera igen' }),
  ).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('readiness.png'),
    fullPage: true,
  });
});

test('accessible responsive navigation in light and dark themes', async ({
  page,
  system,
}, testInfo) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto(system.url);
    await expect(page.getByRole('status')).toHaveText('Anslutningen fungerar');
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('link', { name: 'Hoppa till innehåll' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await expect(page.getByRole('main')).toHaveCSS('outline-style', 'none');
    await expect(page.getByRole('main')).toHaveCSS(
      'box-shadow',
      /-4px 0px 0px 0px/,
    );
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('button', { name: 'Kontrollera igen' }),
    ).toBeFocused();
    await page.goto(system.url);
    await expect(page.getByRole('status')).toHaveText('Anslutningen fungerar');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const menu = page.getByRole('button', { name: 'Meny' });
    if (testInfo.project.name === 'mobile') {
      await expect(page.getByRole('navigation')).toBeHidden();
      await expect(menu).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('navigation')).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(
        page.getByRole('link', { name: 'Start', exact: true }),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(
        page.getByRole('link', { name: 'Anslutning' }),
      ).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
      await expect(page.getByRole('navigation')).toBeHidden();
      await page.keyboard.press('Enter');
      const expandedResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(expandedResults.violations).toEqual([]);
      await page.keyboard.press('Tab');
    } else {
      await expect(menu).toBeHidden();
    }
    await expect(
      page.getByRole('link', { name: 'Start', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Anslutning' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region')).toBeFocused();
    await expect(page.getByRole('region')).toHaveCSS('outline-style', 'none');
    await expect(page.getByRole('region')).toHaveCSS(
      'box-shadow',
      /-4px 0px 0px 0px/,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`shell-${colorScheme}.png`),
      fullPage: true,
    });
  }
});
