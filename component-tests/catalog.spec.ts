import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const stories = [
  'components-button--default',
  'components-button--disabled',
  'components-button--pending',
  'components-status-message--loading',
  'components-status-message--ready',
  'components-status-message--error',
  'patterns-feedback--empty',
  'patterns-feedback--retry',
];
for (const id of stories) {
  test(`${id} is accessible and usable`, async ({
    page,
    request,
  }, testInfo) => {
    const response = await request.get('/index.json');
    const index = await response.json();
    expect(
      index.entries[id],
      'required documented example exists',
    ).toBeDefined();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`/iframe.html?id=${id}&viewMode=story`);
    const example = page.getByRole('main', { name: 'Komponentexempel' });
    await expect(example).toBeVisible();
    if (id.startsWith('components-button')) {
      const button = page.getByRole('button');
      if (id.endsWith('--default')) {
        await page.keyboard.press('Tab');
        await expect(button).toBeFocused();
        await expect(button).toHaveCSS('outline-style', 'solid');
        await expect(button).toHaveCSS('outline-width', '3px');
        await page.keyboard.press('Enter');
        await expect(page.getByRole('status')).toHaveText('Aktiveringar: 1');
        await page.keyboard.press('Space');
        await expect(page.getByRole('status')).toHaveText('Aktiveringar: 2');
        await expect(button).toBeFocused();
      } else {
        await expect(button).toBeDisabled();
        await button.click({ force: true });
        await page.keyboard.press('Tab');
        await expect(button).not.toBeFocused();
        await expect(page.getByRole('status')).toHaveText('Aktiveringar: 0');
        if (id.endsWith('--pending'))
          await expect(button).toHaveAttribute('aria-busy', 'true');
      }
    } else if (id.startsWith('components-status-message')) {
      const texts: Record<string, string> = {
        loading: 'Kontrollerar anslutningen…',
        ready: 'Anslutningen fungerar',
        error: 'Det gick inte att ansluta just nu.',
      };
      await expect(page.getByRole('status')).toHaveText(
        texts[id.split('--')[1]!]!,
      );
      await expect(page.getByRole('status')).toHaveAttribute(
        'aria-live',
        'polite',
      );
    } else if (id.endsWith('--empty')) {
      await expect(
        page.getByRole('heading', { name: 'Inget att visa ännu' }),
      ).toBeVisible();
      await expect(
        page.getByText('Det här exemplet innehåller inga poster.'),
      ).toBeVisible();
      await expect(page.getByRole('status')).toHaveCount(0);
    } else {
      await expect(page.getByRole('status')).toHaveText(
        'Det gick inte att ansluta just nu.',
      );
      await page.keyboard.press('Tab');
      await expect(
        page.getByRole('button', { name: 'Försök igen' }),
      ).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('status')).toHaveText(
        'Anslutningen fungerar',
      );
      await expect(
        page.getByRole('button', { name: 'Kontrollera igen' }),
      ).toBeFocused();
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations).toEqual([]);
    expect(errors).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`${id}.png`),
      fullPage: true,
    });
  });
}
