import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

test('external accessibility runner owns the scan and still detects violations', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=components-field--default&viewMode=story');
  await expect(
    page.getByRole('textbox', { name: 'Gruppens namn' }),
  ).toBeVisible();
  const manual = await page.evaluate(() => {
    const preview = (
      window as unknown as {
        __STORYBOOK_PREVIEW__: {
          storyStoreValue: {
            userGlobals: { get(): { a11y: { manual: boolean } } };
          };
        };
      }
    ).__STORYBOOK_PREVIEW__;
    return preview.storyStoreValue.userGlobals.get().a11y.manual;
  });
  expect(manual).toBe(true);
  await page.evaluate(() => {
    const button = document.createElement('button');
    button.id = 'intentional-unlabelled-button';
    document.querySelector('main')!.append(button);
  });
  const result = await new AxeBuilder({ page })
    .withRules(['button-name'])
    .analyze();
  expect(result.violations.map(({ id }) => id)).toEqual(['button-name']);
  expect(result.violations[0]!.nodes[0]!.target).toEqual([
    '#intentional-unlabelled-button',
  ]);
});
