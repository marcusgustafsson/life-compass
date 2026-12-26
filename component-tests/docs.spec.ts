import { test, expect } from './fixtures';
test('built documentation renders component props and feedback examples', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const [id, heading, prop] of [
    ['components-button', 'Button', 'disabled'],
    ['components-status-message', 'Status Message', 'state'],
  ] as const) {
    await page.goto(`/iframe.html?id=${id}--docs&viewMode=docs`);
    await expect(
      page.getByRole('heading', { name: heading, exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole('table').getByText(prop, { exact: true }).first(),
    ).toBeVisible();
  }
  await page.goto('/iframe.html?id=patterns-feedback--docs&viewMode=docs');
  await expect(
    page.getByRole('heading', { name: /Empty$/, level: 3 }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Retry$/, level: 3 }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('dark documentation examples retain readable contrast', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const id of [
    'components-button',
    'components-status-message',
    'patterns-feedback',
  ]) {
    await page.goto(`/iframe.html?id=${id}--docs&viewMode=docs`);
    await expect(page.getByRole('status').first()).toBeVisible();
    const { default: AxeBuilder } = await import('@axe-core/playwright');
    const result = await new AxeBuilder({ page })
      .include('[aria-label="Komponentexempel"]')
      .withRules(['color-contrast'])
      .analyze();
    expect(result.violations).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`${id}-dark-docs.png`),
      fullPage: true,
    });
  }
});

test('inline examples declare Swedish without repeating main landmarks', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=components-status-message--docs&viewMode=docs',
  );
  await expect(page.getByRole('status').first()).toBeVisible();
  const languages = await page
    .getByRole('status')
    .evaluateAll((statuses) =>
      statuses.map((status) => status.closest('[lang]')?.getAttribute('lang')),
    );
  expect(languages.every((language) => language === 'sv')).toBe(true);
  await expect(
    page.getByRole('main', { name: 'Komponentexempel' }),
  ).toHaveCount(0);
});

test('inline feedback sections reference their own unique heading', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=patterns-feedback--docs&viewMode=docs');
  await expect(page.getByRole('region').first()).toBeVisible();
  const ids = await page
    .locator('section[aria-labelledby]')
    .evaluateAll((sections) =>
      sections.map((section) => ({
        id: section.getAttribute('aria-labelledby'),
        ownsHeading: section.contains(
          document.getElementById(section.getAttribute('aria-labelledby')!),
        ),
      })),
    );
  expect(ids.length).toBeGreaterThan(1);
  expect(new Set(ids.map(({ id }) => id)).size).toBe(ids.length);
  expect(ids.every(({ ownsHeading }) => ownsHeading)).toBe(true);
});
test('inline Select examples have unique label/hint associations and readable dark contrast', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/iframe.html?id=components-select--docs&viewMode=docs');
  await expect(page.getByRole('combobox').first()).toBeVisible();
  const fields = await page.getByRole('combobox').evaluateAll((elements) =>
    elements.map((element) => ({
      id: element.id,
      labels: Array.from((element as HTMLSelectElement).labels, (label) => ({
        target: label.htmlFor,
        text: label.textContent,
      })),
      description: document.getElementById(
        element.getAttribute('aria-describedby') ?? '',
      )?.textContent,
    })),
  );
  expect(fields.length).toBeGreaterThan(1);
  expect(new Set(fields.map((f) => f.id)).size).toBe(fields.length);
  expect(
    fields.every(
      (f) =>
        f.labels.length === 1 &&
        f.labels[0]?.target === f.id &&
        f.labels[0].text === 'Visa arbetsyta' &&
        f.description === 'Välj en personlig eller gemensam arbetsyta.',
    ),
  ).toBe(true);
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  expect(
    (
      await new AxeBuilder({ page })
        .include('[aria-label="Komponentexempel"]')
        .withRules(['color-contrast'])
        .analyze()
    ).violations,
  ).toEqual([]);
});
