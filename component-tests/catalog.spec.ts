import { test, expect } from './fixtures';
import AxeBuilder from '@axe-core/playwright';
const stories = [
  'patterns-responsibilities--balance',
  'patterns-handoffs--shared-week',
  'patterns-reflection-history--quarter',
  'components-button--default',
  'components-button--disabled',
  'components-button--pending',
  'components-status-message--loading',
  'components-status-message--ready',
  'components-status-message--error',
  'patterns-feedback--empty',
  'patterns-feedback--retry',
];
for (const id of stories) {
  test(`${id} is accessible and usable`, async ({
    page,
    request,
  }, testInfo) => {
    const response = await request.get('/index.json');
    const index = await response.json();
    expect(
      index.entries[id],
      'required documented example exists',
    ).toBeDefined();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`/iframe.html?id=${id}&viewMode=story`);
    const example = page.getByRole('main', { name: 'Komponentexempel' });
    await expect(example).toBeVisible();
    if (id.startsWith('components-button')) {
      const button = page.getByRole('button');
      if (id.endsWith('--default')) {
        await page.keyboard.press('Tab');
        await expect(button).toBeFocused();
        await expect(button).toHaveCSS('outline-style', 'solid');
        await expect(button).toHaveCSS('outline-width', '3px');
        await page.keyboard.press('Enter');
        await expect(page.getByRole('status')).toHaveText('Aktiveringar: 1');
        await page.keyboard.press('Space');
        await expect(page.getByRole('status')).toHaveText('Aktiveringar: 2');
        await expect(button).toBeFocused();
      } else {
        await expect(button).toBeDisabled();
        await button.click({ force: true });
        await page.keyboard.press('Tab');
        await expect(button).not.toBeFocused();
        await expect(page.getByRole('status')).toHaveText('Aktiveringar: 0');
        if (id.endsWith('--pending'))
          await expect(button).toHaveAttribute('aria-busy', 'true');
      }
    } else if (id.startsWith('components-status-message')) {
      const texts: Record<string, string> = {
        loading: 'Kontrollerar anslutningen…',
        ready: 'Anslutningen fungerar',
        error: 'Det gick inte att ansluta just nu.',
      };
      await expect(page.getByRole('status')).toHaveText(
        texts[id.split('--')[1]!]!,
      );
      await expect(page.getByRole('status')).toHaveAttribute(
        'aria-live',
        'polite',
      );
    } else if (id.endsWith('--shared-week')) {
      await expect(example.getByRole('table')).toContainText('Alex · 07:45');
      await expect(example.getByRole('table')).toContainText('Behövs inte');
    } else if (id.endsWith('--balance')) {
      const owner = example.getByRole('button', {
        name: 'Mentalt ansvar · Alexandra',
      });
      await owner.press('Enter');
      await expect(example.getByRole('dialog')).toContainText('Matinköp');
      await page.keyboard.press('Escape');
      await expect(owner).toBeFocused();
    } else if (id.endsWith('--quarter')) {
      await expect(example).toContainText('Vårpromenader');
      await expect(example).toContainText('2026-03-31');
    } else if (id.endsWith('--empty')) {
      await expect(
        page.getByRole('heading', { name: 'Inget att visa ännu' }),
      ).toBeVisible();
      await expect(
        page.getByText('Det här exemplet innehåller inga poster.'),
      ).toBeVisible();
      await expect(page.getByRole('status')).toHaveCount(0);
    } else {
      await expect(page.getByRole('status')).toHaveText(
        'Det gick inte att ansluta just nu.',
      );
      await page.keyboard.press('Tab');
      await expect(
        page.getByRole('button', { name: 'Försök igen' }),
      ).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('status')).toHaveText(
        'Anslutningen fungerar',
      );
      await expect(
        page.getByRole('button', { name: 'Kontrollera igen' }),
      ).toBeFocused();
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations).toEqual([]);
    expect(errors).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`${id}.png`),
      fullPage: true,
    });
  });
}

test('page help explains the audience and closes without losing keyboard focus', async ({
  page,
}) => {
  for (const [story, audience] of [
    ['personal', 'Bara du'],
    ['group', 'Alla i gruppen'],
  ] as const) {
    await page.goto(
      '/iframe.html?id=patterns-page-help--' + story + '&viewMode=story',
    );
    const trigger = page.getByRole('button', { name: 'Hjälp med Livshjulet' });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.press('Enter');
    const panel = page.getByRole('region', { name: 'Livshjulet' });
    await expect(panel).toContainText(audience);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await trigger.press('Escape');
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
  }
});

test('page help offers an optional guide with keyboard navigation and a short tip', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=patterns-page-help--personal&viewMode=story',
  );
  const help = page.getByRole('button', { name: 'Hjälp med Livshjulet' });
  await help.press('Space');
  const start = page.getByRole('button', { name: 'Så fungerar Samtid' });
  await expect(start).toBeVisible();
  await start.press('Enter');
  const guide = page.getByRole('dialog', { name: 'Så fungerar Samtid' });
  for (const name of [
    'Din arbetsyta',
    'Vi tillsammans',
    'Vår riktning',
    'Vår vardag',
    'Reflektion',
    'Inställningar',
  ]) {
    await expect(
      guide.getByRole('heading', { name, exact: true }),
    ).toBeFocused();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    if (name !== 'Inställningar')
      await guide.getByRole('button', { name: 'Nästa' }).press('Enter');
  }
  await guide.getByLabel('Visa korta sidtips').check();
  await page.keyboard.press('Escape');
  await expect(start).toBeFocused();
  await help.press('Space');
  await expect(page.getByRole('note', { name: 'Sidtips' })).toContainText(
    'hur nöjd du är',
  );
});

test('a topic can be expanded inside a chapter and resets between chapters', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=patterns-page-help--overview&viewMode=story',
  );
  await page.getByRole('button', { name: 'Så fungerar Samtid' }).press('Enter');
  const guide = page.getByRole('dialog');
  const next = guide.getByRole('button', { name: 'Nästa' });
  await next.press('Enter');
  await next.press('Enter');
  const trigger = guide.getByRole('button', { name: 'Om Årshjulet' });
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.press('Space');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(guide.getByText(/Välj år och skriv/)).toBeVisible();
  await expect(guide.getByText(/Välj år och skriv/)).toBeInViewport();
  await expect(
    guide.getByText('Bra att veta').filter({ visible: true }),
  ).toBeInViewport({ ratio: 1 });
  await expect(trigger).toBeInViewport();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await next.press('Enter');
  await guide.getByRole('button', { name: 'Tillbaka' }).press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('first step puts a visible focus ring on the field and retains its draft', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=patterns-page-help--first-step&viewMode=story',
  );
  const field = page.getByRole('textbox', { name: 'Fånga en uppgift' });
  await expect(field).toBeVisible();
  await field.fill('Packa matsäck');
  await page.getByRole('button', { name: 'Hjälp med Uppgifter' }).click();
  const first = page.getByRole('button', { name: 'Visa första steget' });
  await expect(first).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await first.click();
  await expect(first).toHaveCount(0);
  await expect(field).toBeFocused();
  await expect(field).toHaveCSS('outline-width', '3px');
  await expect(field).toHaveValue('Packa matsäck');
});

test('check-in example demonstrates the private default and optional answers', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=patterns-check-in--private&viewMode=story');
  await page.getByLabel('Okej', { exact: true }).check({ timeout: 4000 });
  for (let i = 0; i < 4; i++)
    await page.getByRole('button', { name: 'Nästa' }).click();
  await expect(page.getByLabel('Behåll för mig själv')).toBeChecked();
  await expect(
    page.getByRole('button', { name: 'Spara privat' }),
  ).toBeEnabled();
});

test('family days appear in each month without changing milestone counts', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=patterns-family-year--holiday&viewMode=story',
  );
  for (const month of ['Juli', 'Augusti']) {
    const target = page.getByRole('button', {
      name: new RegExp(month + '.*0.*1 familjeaktivitet'),
    });
    await expect(target).toBeVisible({ timeout: 4000 });
    await target.press('Enter');
    await expect(target).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.getByText(/Pricken visar/)).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
});

test('agreed week groups unplanned days while keeping portions, shopper and date readable', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=patterns-agreed-week--shared&viewMode=story',
  );
  await expect(page.getByText('En kväll för oss', { exact: true })).toBeVisible(
    { timeout: 4000 },
  );
  await expect(
    page.getByText('Ingen middag planerad', { exact: true }),
  ).toHaveCount(1);
  for (const text of [
    'tisdag 15 december',
    'söndag 20 december',
    '3 portioner',
    '2026-12-13',
    'Sam',
    'Tomater 300 g',
  ])
    await expect(page.locator('main')).toContainText(text);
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
});

test('quick create keeps identically named groups distinct from personal work', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=patterns-quick-create--choose&viewMode=story',
  );
  const picker = page.getByLabel('Välj arbetsyta', { exact: true });
  await expect(picker).toHaveValue('');
  await expect(picker.locator('option')).toHaveText([
    'Var vill du spara?',
    'Mitt liv · Bara du',
    'Hemma · 11111111 · Alla i gruppen',
    'Hemma · 22222222 · Alla i gruppen',
  ]);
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
});
