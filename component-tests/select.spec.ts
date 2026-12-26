import { test, expect } from './fixtures';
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

test('dropdown arrow stays centered and inset with space for long labels', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=components-select--default&viewMode=story');
  const field = page.getByRole('combobox', { name: 'Visa arbetsyta' });
  await expect(field).toBeVisible();
  const arrow = page.locator('select + svg[aria-hidden="true"]');
  await expect(arrow).toBeVisible();
  for (const scale of ['100%', '200%']) {
    await page.evaluate(
      (value) => (document.documentElement.style.fontSize = value),
      scale,
    );
    const box = (await field.boundingBox())!;
    const mark = (await arrow.boundingBox())!;
    expect(
      Math.abs(box.y + box.height / 2 - mark.y - mark.height / 2),
    ).toBeLessThan(1);
    const inset = box.x + box.width - mark.x - mark.width;
    expect(inset).toBeGreaterThanOrEqual(10);
    expect(inset).toBeLessThanOrEqual(18);
    expect(
      await field.evaluate((node) =>
        parseFloat(getComputedStyle(node).paddingInlineEnd),
      ),
    ).toBeGreaterThan(inset + mark.width);
    await expect(arrow).toHaveCSS('pointer-events', 'none');
    await expect(field).toHaveCSS('appearance', 'none');
  }
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(arrow).toBeHidden();
  await expect(field).not.toHaveCSS('appearance', 'none');
});
