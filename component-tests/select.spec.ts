import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for (const variant of ['default', 'disabled'])
  test(`Select ${variant} has an accessible native keyboard interaction`, async ({
    page,
    request,
  }) => {
    const id = 'components-select--' + variant;
    expect(
      (await (await request.get('/index.json')).json()).entries[id],
    ).toBeDefined();
    await page.goto(`/iframe.html?id=${id}&viewMode=story`);
    const select = page.getByRole('combobox', { name: 'Visa arbetsyta' });
    await expect(select).toHaveAccessibleDescription(
      'Välj en personlig eller gemensam arbetsyta.',
    );
    if (variant === 'default') {
      await page.keyboard.press('Tab');
      await expect(select).toBeFocused();
      await expect(select).toHaveCSS('outline-width', '3px');
      // Native type-ahead works without relying on the platform's popup UI.
      await page.keyboard.press('m');
      await expect(select).toHaveValue('personal');
    } else {
      await expect(select).toBeDisabled();
      await page.keyboard.press('Tab');
      await expect(select).not.toBeFocused();
    }
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
