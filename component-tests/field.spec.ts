import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for (const example of ['default', 'error'])
  test(`Field ${example} has an accessible label, description and visible keyboard focus`, async ({
    page,
    request,
  }) => {
    const id = 'components-field--' + example;
    expect(
      (await (await request.get('/index.json')).json()).entries[id],
    ).toBeDefined();
    await page.goto(`/iframe.html?id=${id}&viewMode=story`);
    const input = page.getByRole('textbox', { name: 'Gruppens namn' });
    await expect(input).toHaveAccessibleDescription(
      example === 'error'
        ? 'Till exempel Vännerna. Skriv ett namn.'
        : 'Till exempel Vännerna.',
    );
    await page.keyboard.press('Tab');
    await expect(input).toBeFocused();
    await expect(input).toHaveCSS('outline-width', '3px');
    await input.fill('Vännerna');
    await expect(input).toHaveValue('Vännerna');
    if (example === 'error')
      await expect(input).toHaveAttribute('aria-invalid', 'true');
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
