import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { login, command } from './wheel-fixtures';

test.use({ hasTouch: true });
const title = 'Så fungerar Samtid';
const dialog = (page: Page) => page.getByRole('dialog', { name: title });
const tip = (page: Page) => page.getByRole('note', { name: 'Sidtips' });
async function menu(page: Page) {
  const button = page.getByRole('button', { name: 'Meny', exact: true });
  if (
    (await button.isVisible()) &&
    (await button.getAttribute('aria-expanded')) === 'false'
  )
    await button.tap();
  return page.getByRole('navigation', { name: 'Huvudnavigation' });
}
async function accessible(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll('dialog[open]')).every(
          (node) => node.scrollWidth <= node.clientWidth,
        ),
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
}

test('welcome tour explains each category and optionally carries tips into the signed-in journey', async ({
  page,
  system,
}, info) => {
  await page.goto(system.url + '/account?returnTo=/overview');
  await expect(page).toHaveTitle('Samtid – Ett liv med riktning');
  const brand = page
    .getByRole('complementary')
    .getByText('Samtid', { exact: true });
  await expect(brand).toBeVisible();
  await expect(brand).toHaveCSS('font-family', /sans-serif/);
  const mark = brand.locator('img[alt=""]');
  await expect(mark).toBeVisible();
  expect(await mark.evaluate((node) => node.clientWidth)).toBeLessThanOrEqual(
    32,
  );
  await expect
    .poll(() => mark.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href',
    (await mark.getAttribute('src')) ?? '',
  );
  await page.getByLabel('Namn').fill('Alex');
  await page.getByLabel('E-post för testkonto').fill('tour@example.test');
  await page.getByRole('button', { name: 'Fortsätt med testkonto' }).click();
  await expect(
    page.getByRole('heading', { name: 'Välkommen till Samtid' }),
  ).toBeVisible();
  const draft = page.getByRole('textbox', { name: 'Namn' });
  await draft.fill('Alexandra');
  const start = page.getByRole('button', { name: title, exact: true });
  await start.press('Enter');
  const guide = dialog(page);
  await expect(guide).toContainText('Steg 1 av 6');
  await expect(guide).toContainText('Överblick');
  await expect(guide).toContainText('Mitt liv');
  await expect(guide).toContainText('Samlad vy');
  await guide.getByRole('button', { name: 'Nästa', exact: true }).tap();
  await expect(
    guide.getByRole('heading', { name: 'Vi tillsammans', exact: true }),
  ).toBeFocused();
  await expect(guide).toContainText('Livskompassen');
  await guide.getByRole('button', { name: 'Tillbaka', exact: true }).click();
  await expect(guide).toContainText('Steg 1 av 6');
  await guide.getByRole('button', { name: 'Nästa', exact: true }).click();
  await guide.getByRole('button', { name: 'Nästa', exact: true }).click();
  await expect(
    guide.getByRole('heading', { name: 'Vår riktning' }),
  ).toBeFocused();
  await expect(guide).toContainText('Årshjulet');
  await guide.getByRole('button', { name: 'Nästa' }).click();
  await expect(
    guide.getByRole('heading', { name: 'Vår vardag', exact: true }),
  ).toBeVisible();
  for (const name of [
    'Veckoplanering',
    'Kalender',
    'Uppgifter',
    'Mat & inköp',
    'Projekt',
    'Återkommande',
  ])
    await expect(guide).toContainText(name);
  await accessible(page);
  await page.screenshot({ path: info.outputPath('everyday-guide.png') });
  await guide.getByRole('button', { name: 'Nästa', exact: true }).tap();
  await expect(
    guide.getByRole('heading', { name: 'Reflektion', exact: true }),
  ).toBeFocused();
  await expect(guide).toContainText('Delade reflektioner');
  await guide.getByRole('button', { name: 'Nästa' }).click();
  await expect(
    guide.getByRole('heading', { name: 'Inställningar' }),
  ).toBeFocused();
  await expect(guide).toContainText('Påminnelser');
  await guide.getByLabel('Visa korta sidtips').check();
  await guide.getByRole('button', { name: 'Klar', exact: true }).press('Enter');
  await expect(guide).toHaveCount(0);
  await expect(start).toBeFocused();
  await expect(draft).toHaveValue('Alexandra');
  await page.getByRole('button', { name: 'Spara och fortsätt' }).click();
  await expect(page).toHaveURL(system.url + '/overview');
  await expect(tip(page)).toContainText('Samlad');
  await (
    await menu(page)
  )
    .getByRole('link', { name: 'Kalender', exact: true })
    .tap();
  await expect(tip(page)).toContainText('milstolpar');
  await tip(page).getByRole('button', { name: 'Läs mer' }).click();
  await expect(
    page.getByRole('button', { name: 'Hjälp med Kalender' }),
  ).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('checkbox', { name: 'Visa korta sidtips' }).uncheck();
  await page.getByRole('button', { name: 'Hjälp med Kalender' }).click();
  await expect(tip(page)).toHaveCount(0);
});

test('category information preserves drafts, menu focus and audience and lets existing members replay the guide', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'existing@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Vänner',
  });
  const { workspaceId } = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/tasks',
  );
  const draft = page.getByLabel('Fånga en uppgift');
  await draft.fill('Oskrivet förslag');
  const nav = await menu(page);
  const guide = dialog(page);
  for (const name of [
    'Vi tillsammans',
    'Vår riktning',
    'Vår vardag',
    'Reflektion',
    'Inställningar',
  ]) {
    const trigger = nav.getByRole('button', {
      name: 'Om ' + name,
      exact: true,
    });
    await trigger.press('Enter');
    await expect(
      guide.getByRole('heading', { name, exact: true }),
    ).toBeVisible();
    await expect(guide).not.toContainText('Oskrivet förslag');
    await page.keyboard.press('Escape');
    await expect(guide).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(nav).toBeVisible();
  }
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: 'Meny', exact: true }).tap();
  const help = page.getByRole('button', { name: 'Hjälp med Uppgifter' });
  await help.tap();
  await page.getByRole('button', { name: title, exact: true }).tap();
  await expect(guide).toContainText('Steg 1 av 6');
  await guide.getByRole('button', { name: 'Stäng guiden' }).tap();
  await page.getByRole('checkbox', { name: 'Visa korta sidtips' }).check();
  await help.click();
  await expect(tip(page)).toContainText('bocka av');
  await expect(draft).toHaveValue('Oskrivet förslag');
  await accessible(page);
  await page.screenshot({ path: info.outputPath('page-tip.png') });
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption(workspaceId);
  await (
    await menu(page)
  )
    .getByRole('link', { name: 'Livshjulet', exact: true })
    .tap();
  await expect(tip(page)).toContainText('tillsammans');
  await tip(page).getByRole('button', { name: 'Dölj sidtips' }).tap();
  await expect(tip(page)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Hjälp med Livshjulet' }),
  ).toBeFocused();
  await page.goto(system.url + '/overview');
  await page.getByRole('button', { name: title, exact: true }).tap();
  await expect(guide).toContainText('Steg 1 av 6');
});

test('reading the guide never completes account setup, failed saves can be retried and tips reset on reload', async ({
  page,
  system,
}, info) => {
  await page.goto(system.url + '/account?returnTo=/overview');
  await page.getByLabel('Namn').fill('Alex');
  await page
    .getByLabel('E-post för testkonto')
    .fill('retry-guide@example.test');
  await page.getByRole('button', { name: 'Fortsätt med testkonto' }).click();
  const welcome = page.getByRole('heading', { name: 'Välkommen till Samtid' });
  await expect(welcome).toBeVisible();
  await accessible(page);
  await page.screenshot({ path: info.outputPath('welcome.png') });
  let saves = 0;
  await page.route('**/api/onboarding', (route) =>
    ++saves === 1
      ? route.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } })
      : route.continue(),
  );
  const name = page.getByRole('textbox', { name: 'Namn' });
  await name.fill('Lou');
  const guide = dialog(page);
  await page.getByRole('button', { name: title, exact: true }).click();
  for (let i = 1; i < 6; i++)
    await guide.getByRole('button', { name: 'Nästa' }).click();
  await guide.getByLabel('Visa korta sidtips').check();
  await guide.getByRole('button', { name: 'Klar' }).click();
  expect(saves).toBe(0);
  const save = page.getByRole('button', { name: 'Spara och fortsätt' });
  await save.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(name).toHaveValue('Lou');
  await save.click();
  await expect(tip(page)).toBeVisible();
  expect(saves).toBe(2);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Samlad översikt', level: 1 }),
  ).toBeVisible();
  await expect(tip(page)).toHaveCount(0);
  await expect(guide).toHaveCount(0);
});

test('only categories have menu buttons and each destination explains itself beside its heading', async ({
  page,
  system,
}, info) => {
  const u = await login(page, system.url, 'topics@example.test');
  const group = await command(page, system.url, '/api/groups', {
    name: 'Hemma',
  });
  const url = system.url + '/workspaces/' + u.personalWorkspaceId + '/tasks';
  await page.goto(url);
  const draft = page.getByLabel('Fånga en uppgift');
  await draft.fill('Privat utkast');
  const nav = await menu(page);
  test.setTimeout(60_000);
  await expect(nav.getByRole('link', { name: 'Årshjulet' })).toBeVisible();
  await expect(nav.getByRole('button')).toHaveCount(5);
  for (const name of [
    'Vi tillsammans',
    'Vår riktning',
    'Vår vardag',
    'Reflektion',
    'Inställningar',
  ]) {
    await expect(nav.getByRole('button', { name: 'Om ' + name })).toBeVisible();
  }
  await page.screenshot({ path: info.outputPath('clean-menu.png') });
  const wrappedLinks = await nav.getByRole('link').evaluateAll((links) =>
    links
      .filter((link) => {
        const text = link.lastChild;
        if (!text) return false;
        const range = document.createRange();
        range.selectNodeContents(text);
        return (
          range.getBoundingClientRect().height >
          parseFloat(getComputedStyle(link).lineHeight)
        );
      })
      .map((link) => link.textContent),
  );
  expect(wrappedLinks).toEqual([]);
  if (info.project.name === 'mobile') await page.keyboard.press('Escape');
  const current = page.getByRole('button', { name: 'Hjälp med Uppgifter' });
  await current.press('Enter');
  await current.press('Escape');
  await expect(draft).toHaveValue('Privat utkast');
  await expect(page).toHaveURL(url);
  for (const [name, detail, menuLabel] of [
    ['Veckoplanering', 'prioritering'],
    ['Kalender', 'Ny händelse'],
    ['Uppgifter', 'inkorgen', 'Uppgifter & checklistor'],
    ['Mat & inköp', 'ingredienser'],
    ['Projekt', 'Nytt projekt'],
    ['Påminnelser', 'privata'],
    ['Återkommande', 'Ny serie'],
    ['Livskompassen', 'livsuppdrag'],
    ['Övningar', 'Tidskollen'],
    ['Livshjulet', 'Bara du'],
    ['Årshjulet', 'milstolpe'],
    ['Mål', 'Nytt mål'],
    ['Ekonomi', 'saldon'],
    ['Delade reflektioner', 'återkalla'],
    ['Överblick', 'Kommande'],
    ['Profil och inställningar', 'Kompakt meny', 'Min profil'],
    ['Grupper och medlemskap', 'inbjudningslänk', 'Hushåll och grupper'],
  ] as const) {
    await (
      await menu(page)
    )
      .getByRole('link', { name: menuLabel ?? name, exact: true })
      .tap();
    const trigger = page.getByRole('button', {
      name: 'Hjälp med ' + name,
      exact: true,
    });
    await expect(trigger).toBeVisible();
    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible();
    const title = (await heading.boundingBox())!;
    const icon = (await trigger.boundingBox())!;
    expect(icon.y + icon.height / 2, name).toBeGreaterThanOrEqual(title.y);
    expect(icon.y + icon.height / 2, name).toBeLessThanOrEqual(
      title.y + title.height,
    );
    expect(icon.width).toBeGreaterThanOrEqual(44);
    expect(icon.height).toBeGreaterThanOrEqual(44);
    const before = page.url();
    await trigger.tap();
    const sheet = page
      .getByRole('region', { name, exact: true })
      .filter({ hasText: 'Börja här' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('Bra att veta');
    await expect(sheet).toContainText(detail);
    await expect(sheet).not.toContainText('Privat utkast');
    if (name === 'Veckoplanering') {
      await expect(sheet.getByText(name, { exact: true })).toHaveCount(0);
      await accessible(page);
      await page.screenshot({ path: info.outputPath('week-help.png') });
    }
    await trigger.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(before);
  }
  const { workspaceId } = await (
    await page.request.get(system.url + '/api/groups/' + group.id)
  ).json();
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption(workspaceId);
  await (
    await menu(page)
  )
    .getByRole('link', { name: 'Livshjulet', exact: true })
    .tap();
  const groupHelp = page.getByRole('button', { name: 'Hjälp med Livshjulet' });
  await groupHelp.press('Enter');
  await expect(
    page.getByRole('region', { name: 'Livshjulet', exact: true }),
  ).toContainText('Alla i gruppen');
  await groupHelp.press('Escape');
  const groupNav = await menu(page);
  await groupNav.getByRole('button', { name: 'Om Vi tillsammans' }).tap();
  const wheel = dialog(page).getByRole('button', { name: 'Om Livshjulet' });
  await wheel.tap();
  await expect(dialog(page).getByText(/Alla i gruppen/)).toBeVisible();
  await page.screenshot({ path: info.outputPath('group-wheel-help.png') });
  await expect(wheel).toHaveAttribute('aria-expanded', 'true');
  await wheel.tap();
  await expect(wheel).toHaveAttribute('aria-expanded', 'false');
});

test('form buttons, inputs and selects share a corner radius', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'forms@example.test');
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/tasks',
  );
  const field = page.getByLabel('Fånga en uppgift');
  await expect(field).toBeVisible();
  const radius = await field.evaluate(
    (node) => getComputedStyle(node).borderRadius,
  );
  const submit = page.getByRole('button', { name: 'Logga ut' });
  expect(parseFloat(radius)).toBeGreaterThanOrEqual(
    (await field.boundingBox())!.height / 2,
  );
  await expect(
    page.getByRole('button', { name: 'Lägg i inkorgen', exact: true }),
  ).toHaveCSS('border-radius', radius);
  await expect(submit).toHaveCSS('border-radius', radius);
  await expect(
    page.getByRole('combobox', { name: 'Visa arbetsyta' }),
  ).toHaveCSS('border-radius', radius);
});

test('the information glyph is centered on the capital letters of the heading', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'alignment@example.test');
  await page.goto(
    system.url + '/workspaces/' + u.personalWorkspaceId + '/tasks',
  );
  const help = page.getByRole('button', { name: 'Hjälp med Uppgifter' });
  await expect(help).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const expanded of [false, true]) {
    if (expanded) await help.tap();
    const center = await page
      .getByRole('heading', { level: 1, name: 'Uppgifter' })
      .evaluate((node) => {
        // Measure the font's cap height at the baseline, independently of h1 line spacing.
        const probe = document.createElement('span');
        probe.style.cssText =
          'display:inline-block;height:1cap;width:0;vertical-align:baseline';
        node.prepend(probe);
        const rect = probe.getBoundingClientRect();
        probe.remove();
        return rect.y + rect.height / 2;
      });
    const glyph = (await help.locator('svg').boundingBox())!;
    expect(Math.abs(glyph.y + glyph.height / 2 - center)).toBeLessThanOrEqual(
      0.5,
    );
  }
});

test('first step reveals the actual control without activating it or changing a draft', async ({
  page,
  system,
}) => {
  const u = await login(page, system.url, 'starting@example.test');
  const base = system.url + '/workspaces/' + u.personalWorkspaceId;
  await page.goto(base + '/tasks');
  const draft = page.getByLabel('Fånga en uppgift');
  await draft.fill('Oskrivet förslag');
  const show = page.getByRole('button', { name: 'Visa första steget' });
  const writes: string[] = [];
  page.on('request', (req) => {
    if (req.method() !== 'GET' && req.url().includes('/api/'))
      writes.push(req.url());
  });
  for (const [name, target] of [
    ['Uppgifter', draft],
    [
      'Veckoplanering',
      page.getByRole('button', { name: 'Skapa veckoplan', exact: true }),
    ],
    [
      'Kalender',
      page.getByRole('button', { name: 'Ny händelse', exact: true }),
    ],
    [
      'Övningar',
      page.getByRole('button', { name: 'Utforska tidskollen', exact: true }),
    ],
    ['Årshjulet', page.getByLabel('Välj år', { exact: true })],
    [
      'Livshjulet',
      page.getByRole('link', { name: 'Anpassa områden i Livskompassen' }),
    ],
  ] as const) {
    if (name !== 'Uppgifter')
      await (await menu(page)).getByRole('link', { name, exact: true }).tap();
    const help = page.getByRole('button', {
      name: 'Hjälp med ' + name,
      exact: true,
    });
    await help.tap();
    const before = page.url();
    await expect(show).toBeVisible();
    if (name === 'Uppgifter') await show.press('Enter');
    else await show.tap();
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();
    await expect(help).toHaveAttribute('aria-expanded', 'false');
    await expect(page).toHaveURL(before);
    if (name === 'Uppgifter')
      await expect(draft).toHaveValue('Oskrivet förslag');
    if (name === 'Kalender') {
      await target.tap();
      await expect(page.getByLabel('Händelsens namn')).toBeVisible();
      await help.tap();
      await expect(show).toHaveCount(0);
    }
  }
  expect(writes).toEqual([]);
  await command(
    page,
    system.url,
    '/api/workspaces/' + u.personalWorkspaceId + '/areas/defaults',
    {},
  );
  await page.reload();
  await page.getByRole('button', { name: 'Hjälp med Livshjulet' }).tap();
  await show.tap();
  await expect(
    page.getByRole('button', { name: 'Ny reflektion', exact: true }),
  ).toBeFocused();
});
