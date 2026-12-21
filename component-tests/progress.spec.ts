import { test, expect } from './fixtures';
import AxeBuilder from '@axe-core/playwright';
test('documents measured, zero and unknown progress without conflating them', async ({
  page,
}) => {
  for (const [story, label] of [
    ['measured', 'Läsa tolv böcker: 58,3 %'],
    ['zero', 'Läsa tolv böcker: 0 %'],
    ['unknown', 'Lugnare vardagskvällar: —'],
  ] as const) {
    await page.goto(
      '/iframe.html?id=components-progressring--' + story + '&viewMode=story',
    );
    await expect(page.getByRole('img', { name: label })).toBeVisible();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
  }
});
