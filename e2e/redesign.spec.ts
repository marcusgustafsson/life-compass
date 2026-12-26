import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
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
  for (const name of [
    'Vi tillsammans',
    'Vår riktning',
    'Vår vardag',
    'Reflektion',
    'Inställningar',
  ]) {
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

test('rounded overview actions, tags, tabs and fields stay readable at different sizes', async ({
  page,
  system,
}, info) => {
  const user = await login(page, system.url);
  await command(page, system.url, '/api/groups', { name: 'Vänner' });
  await page.goto(system.url + '/overview');
  const direction = page.getByRole('region', { name: 'Veckans riktning' });
  const primary = direction.getByRole('link', { name: 'Guidade övningar' });
  await expect(primary).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Huvudnavigation' });
  const menu = page.getByRole('button', { name: 'Meny', exact: true });
  if (info.project.name === 'mobile') await menu.click();
  const current = nav.getByRole('link', { name: 'Överblick', exact: true });
  const pill = async (control: Locator) => {
    await expect(control).toBeVisible();
    const [radius, shortSide] = await control.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return [
        parseFloat(getComputedStyle(node).borderTopLeftRadius),
        Math.min(rect.height, rect.width),
      ] as const;
    });
    expect(radius).toBeGreaterThanOrEqual(shortSide / 2);
  };
  await pill(current);
  if (info.project.name === 'mobile') await menu.click();
  await pill(page.getByRole('combobox', { name: 'Visa arbetsyta' }));
  await pill(page.getByRole('button', { name: 'Skapa nytt' }));
  await pill(page.getByText(/^Vecka [0-9]+$/).first());
  const agenda = page.getByRole('region', { name: 'Kommande', exact: true });
  await pill(agenda.getByRole('group', { name: 'Visning' }));
  await pill(agenda.getByText('Dag', { exact: true }));
  await pill(agenda.getByRole('button', { pressed: true }).first());
  const actions = direction.getByRole('link');
  await expect(actions).toHaveCount(3);
  for (const action of await actions.all()) {
    await pill(action);
    await expect(action.locator('svg')).toBeVisible();
    expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await expect(primary).toHaveAttribute(
    'href',
    '/workspaces/' + user.personalWorkspaceId + '/compass?exercises=1',
  );
  const arrow = primary.locator('svg');
  await pill(arrow);
  const mark = (await arrow.boundingBox())!;
  const box = (await primary.boundingBox())!;
  expect(mark.width).toBe(mark.height);
  expect(mark.x).toBeGreaterThan(box.x + box.width / 2);
  expect(
    Math.abs(mark.y + mark.height / 2 - box.y - box.height / 2),
  ).toBeLessThan(1);
  await direction.screenshot({ path: info.outputPath('actions.png') });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  for (const action of await actions.all()) {
    expect(
      await action.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await page.emulateMedia({ forcedColors: 'active' });
  await actions.nth(1).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(primary).toBeFocused();
  await expect(primary).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Guidade övningar', exact: true }),
  ).toBeVisible();
});
