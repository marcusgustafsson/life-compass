import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for (const variant of ['default', 'disabled'])
  test(`Textarea ${variant} preserves native label and keyboard behavior`, async ({
    page,
    request,
  }) => {
    const id = 'components-textarea--' + variant;
    expect(
      (await (await request.get('/index.json')).json()).entries[id],
    ).toBeDefined();
    await page.goto('/iframe.html?id=' + id + '&viewMode=story');
    const field = page.getByRole('textbox', { name: 'Reflektion' });
    await expect(field).toHaveAccessibleDescription('Skriv med egna ord.');
    if (variant === 'default') {
      await page.keyboard.press('Tab');
      await expect(field).toBeFocused();
      await expect(field).toHaveCSS('outline-width', '3px');
      await field.fill('En lugn stund');
      await expect(field).toHaveValue('En lugn stund');
    } else await expect(field).toBeDisabled();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
  });
