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
  await expect(page.getByRole('button')).toBeFocused();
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
