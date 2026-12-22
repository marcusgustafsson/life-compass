import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
async function command(page: Page, base: string, path: string, body: object) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const response = await page.request.post(base + path, {
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data: body,
  });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}
async function login(page: Page, base: string, displayName = 'Alex') {
  await command(page, base, '/api/development/accounts', {
    email: 'redesign@example.test',
    displayName,
  });
  await command(page, base, '/api/onboarding', {});
  return (await (await page.request.get(base + '/api/session')).json()).user;
}
test('shows the nature-led overview with a decorative image, accessible themes and working destinations', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url);
  await command(page, system.url, '/api/groups', { name: 'Familj och vänner' });
  await page.goto(system.url + '/overview/' + user.personalWorkspaceId);
  const photo = page.locator('img[data-scene="overview"]');
  await expect(photo).toBeVisible();
  await expect
    .poll(() =>
      photo.evaluate(
        (el: HTMLImageElement) => el.complete && el.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await expect(
    page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(1);
  const global = page.getByRole('navigation', { name: 'Huvudnavigation' });
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: 'Meny', exact: true }).click();
  await expect(
    global.getByRole('link', { name: 'Överblick', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  if (info.project.name === 'mobile') {
    await global.getByRole('link', { name: 'Start', exact: true }).focus();
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Meny', exact: true }),
    ).toBeFocused();
  }
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: info.outputPath('overview-' + colorScheme + '.png'),
      fullPage: true,
    });
  }
  await page.getByRole('link', { name: 'Planera veckan', exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp('/workspaces/' + user.personalWorkspaceId + '/week'),
  );
  await expect(
    page.getByRole('heading', { name: 'Veckoplanering', exact: true }),
  ).toBeVisible();
});
test('keeps workspace navigation compact and keyboard reachable at320px', async ({
  page,
  system,
}, info) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const user = await login(page, system.url);
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/finance',
  );
  const heading = page.getByRole('heading', { name: 'Ekonomi', exact: true });
  await expect(heading).toBeVisible();
  expect((await heading.boundingBox())!.y).toBeLessThan(600);
  const navigation = page
    .getByRole('navigation')
    .filter({ has: page.getByRole('link', { name: 'Ekonomi', exact: true }) });
  expect((await navigation.boundingBox())!.height).toBeLessThan(100);
  await expect(
    navigation.getByRole('link', { name: 'Ekonomi', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  const active = await navigation
    .getByRole('link', { name: 'Ekonomi', exact: true })
    .boundingBox();
  expect(active!.x).toBeGreaterThanOrEqual(0);
  expect(active!.x + active!.width).toBeLessThanOrEqual(320);
  const last = navigation.getByRole('link', {
    name: 'Delade reflektioner',
    exact: true,
  });
  await last.focus();
  await expect(last).toBeFocused();
  const box = (await last.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath('compact-workspace.png'),
    fullPage: true,
  });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/shared',
  );
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/year/2020',
  );
  await expect(
    page.getByRole('heading', { name: 'Årsplan 2020', exact: true }),
  ).toBeVisible();
  await expect(
    navigation.getByRole('link', { name: 'Årsplanering', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
});
test('keeps long labels and no-image forced-color content usable', async ({
  page,
  system,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const user = await login(page, system.url, 'W'.repeat(80));
  await page.route('**/*warm-journal*', (route) => route.abort());
  await page.goto(system.url + '/overview/' + user.personalWorkspaceId);
  const action = page.getByRole('link', {
    name: 'Planera veckan',
    exact: true,
  });
  await expect(action).toBeVisible();
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await action.focus();
  await expect(action).toBeFocused();
  await expect(action).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(
    new RegExp('/workspaces/' + user.personalWorkspaceId + '/week'),
  );
});

test('keeps long account and group names within320px on their management pages', async ({
  page,
  system,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await login(page, system.url, 'W'.repeat(80));
  await command(page, system.url, '/api/groups', { name: 'G'.repeat(80) });
  for (const route of ['/account', '/groups']) {
    await page.goto(system.url + route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page
        .getByText(route === '/account' ? 'W'.repeat(80) : 'G'.repeat(80), {
          exact: true,
        })
        .last(),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test('keeps focused or active workspace links visible when the viewport narrows', async ({
  page,
  system,
}) => {
  await page.setViewportSize({ width: 740, height: 740 });
  const user = await login(page, system.url);
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/finance',
  );
  await expect(
    page.getByRole('heading', { name: 'Ekonomi', exact: true }),
  ).toBeVisible();
  const navigation = page
    .getByRole('navigation')
    .filter({ has: page.getByRole('link', { name: 'Ekonomi', exact: true }) });
  const last = navigation.getByRole('link', {
    name: 'Delade reflektioner',
    exact: true,
  });
  await last.focus();
  const scroll = await page.evaluate(() => scrollY);
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(last).toBeFocused();
  await expect
    .poll(async () => {
      const box = (await last.boundingBox())!;
      return box.x >= 0 && box.x + box.width <= 320;
    })
    .toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await page.locator('main').focus();
  await page.setViewportSize({ width: 740, height: 740 });
  // Paint the wider orientation before reversing it; ResizeObserver batches same-frame changes.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.setViewportSize({ width: 320, height: 740 });
  const active = navigation.getByRole('link', { name: 'Ekonomi', exact: true });
  await expect
    .poll(async () => {
      const box = (await active.boundingBox())!;
      return box.x >= 0 && box.x + box.width <= 320;
    })
    .toBe(true);
  await expect(page.locator('main')).toBeFocused();
});

test('groups workspace tools by purpose and keeps their real destinations', async ({
  page,
  system,
}) => {
  const user = await login(page, system.url);
  await page.goto(system.url + '/overview/' + user.personalWorkspaceId);
  const workspace = page.getByRole('article', {
    name: 'Mitt liv',
    exact: true,
  });
  for (const name of ['Riktning', 'Vardag', 'Balans och eftertanke']) {
    await expect(
      workspace.getByRole('heading', { name, exact: true }),
    ).toBeVisible();
  }
  await workspace.getByRole('link', { name: 'Mål', exact: true }).click();
  await expect(page).toHaveURL(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/goals',
  );
  await expect(
    page.getByRole('heading', { name: 'Mål', exact: true }),
  ).toBeVisible();
});
