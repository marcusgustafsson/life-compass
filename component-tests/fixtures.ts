import { test as base, expect } from '@playwright/test';

export { expect };
export const test = base.extend({
  page: async ({ page }, use) => {
    // Playwright owns axe in this context. Set Storybook's documented manual
    // global before its preview initializes, leaving ordinary browsing automatic.
    await page.addInitScript(() => {
      if (location.pathname !== '/iframe.html') return;
      const url = new URL(location.href);
      const globals = url.searchParams.get('globals');
      url.searchParams.set(
        'globals',
        [globals, 'a11y.manual:!true'].filter(Boolean).join(';'),
      );
      history.replaceState(null, '', url);
    });
    await use(page);
  },
});
