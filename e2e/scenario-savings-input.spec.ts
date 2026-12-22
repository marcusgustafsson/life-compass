import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
const route = (w: string) => '/workspaces/' + w + '/finance/scenarios';
const planning = (w: string) => '/api/workspaces/' + w + '/finance/planning';
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const panel = (page: Page) =>
  page.getByRole('region', { name: 'Välj sparplaner', exact: true });
async function command(page: Page, base: string, path: string, body: object) {
  const session = await (await page.request.get(base + '/api/session')).json();
  const r = await page.request.post(base + path, {
    headers: { origin: base, 'x-csrf-token': session.csrfToken },
    data: body,
  });
  expect(r.ok(), await r.text()).toBe(true);
  return r.json();
}
async function login(page: Page, base: string) {
  await command(page, base, '/api/development/accounts', {
    email: 'savings-input@example.test',
    displayName: 'Scenario',
  });
  await command(page, base, '/api/onboarding', {});
  return (await (await page.request.get(base + '/api/session')).json()).user
    .personalWorkspaceId as string;
}
const make = (title: string, changes: object = {}) => ({
  id: crypto.randomUUID(),
  title,
  note: 'Privat källanteckning',
  currency: 'SEK',
  amount: '0.10',
  startMonth: '2027-01',
  endMonth: '2027-03',
  ...changes,
});
const change = (r: Record<string, unknown>, changes: object = {}) => ({
  id: r.id,
  title: r.title,
  note: r.note,
  currency: r.currency,
  amount: r.amount,
  startMonth: r.startMonth,
  endMonth: r.endMonth,
  paused: r.paused,
  archived: r.archived,
  expectedVersion: r.version,
  ...changes,
});
async function setup(page: Page, base: string) {
  const w = await login(page, base);
  const a = await command(
    page,
    base,
    planning(w) + '/savings',
    make('Första sparandet'),
  );
  await command(
    page,
    base,
    planning(w) + '/savings',
    make('Andra sparandet', { amount: '0.20' }),
  );
  await page.goto(base + route(w));
  await page.getByLabel('Startkapital', { exact: true }).fill('100');
  await page.getByLabel('Månadssparande', { exact: true }).fill('9');
  await button(page, 'Beräkna scenarier').click();
  return { w, a };
}
async function open(page: Page) {
  await button(page, 'Hämta från sparplaner').click();
  await expect(panel(page)).toBeVisible();
  await page.getByLabel('Sparmånad', { exact: true }).fill('2027-01');
  await button(page, 'Visa sparmånad').click();
  await expect(
    panel(page).getByRole('checkbox', { name: /Första sparandet/ }),
  ).toBeEnabled();
}
const select = (page: Page, name = 'Första sparandet') =>
  panel(page)
    .getByRole('checkbox', { name: new RegExp(name) })
    .check();
const apply = (page: Page) => button(page, 'Använd månadssparandet');
test('previews exact chosen savings, replaces only monthly input and persists assumptions without writes to sources', async ({
  page,
  system,
}, info) => {
  const { w } = await setup(page, system.url);
  const read = async () =>
    await (await page.request.get(system.url + planning(w))).json();
  const before = await read();
  let writes = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/workspaces/')) writes++;
  });
  await open(page);
  await expect(page.getByLabel('Startkapital', { exact: true })).toBeDisabled();
  await select(page);
  await select(page, 'Andra sparandet');
  await expect(panel(page)).toContainText('0,30 SEK');
  await expect(panel(page)).toContainText('hela kalkylperioden');
  await expect(panel(page)).toContainText('Källkopplingen sparas inte');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await panel(page).screenshot({
      path: info.outputPath('input-' + colorScheme + '.png'),
    });
  }
  await apply(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByLabel('Månadssparande', { exact: true })).toHaveValue(
    '0.30',
  );
  await expect(
    page.getByLabel('Månadssparande', { exact: true }),
  ).toBeFocused();
  await expect(page.getByLabel('Startkapital', { exact: true })).toHaveValue(
    '100',
  );
  await expect(
    page.getByRole('region', { name: 'Jämförelse', exact: true }),
  ).toHaveCount(0);
  expect(writes).toBe(0);
  expect(await read()).toEqual(before);
  await expect(
    page.getByRole('region', { name: 'Kopierat underlag', exact: true }),
  ).toContainText('Första sparandet');
  await button(page, 'Beräkna scenarier').click();
  await button(page, 'Spara jämförelse').click();
  await page.getByLabel('Namn', { exact: true }).fill('Från sparplaner');
  await button(page, 'Spara scenario').click();
  await expect(
    page.getByRole('heading', { name: 'Från sparplaner', exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole('article')
    .filter({
      has: page.getByRole('heading', { name: 'Från sparplaner', exact: true }),
    })
    .getByRole('button', { name: 'Öppna', exact: true })
    .click();
  await expect(page.getByLabel('Månadssparande', { exact: true })).toHaveValue(
    '0.30',
  );
  await expect(
    page.getByRole('region', { name: 'Kopierat underlag', exact: true }),
  ).toHaveCount(0);
  expect(await read()).toEqual(before);
});
test('supports partial month text, inclusive dates and exclusions without converting currencies', async ({
  page,
  system,
}) => {
  // Keep the unsupported month fallback in place across React type assignments.
  await page.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'type',
    )!;
    Object.defineProperty(HTMLInputElement.prototype, 'type', {
      ...descriptor,
      set(value: string) {
        descriptor.set!.call(this, value === 'month' ? 'text' : value);
      },
    });
  });
  const { w } = await setup(page, system.url);
  await command(
    page,
    system.url,
    planning(w) + '/savings',
    make('Europlan', { currency: 'EUR' }),
  );
  const paused = await command(
    page,
    system.url,
    planning(w) + '/savings',
    make('Pausad plan'),
  );
  await command(
    page,
    system.url,
    planning(w) + '/savings/' + paused.id + '/edit',
    change(paused, { paused: true }),
  );
  await open(page);
  await expect(
    panel(page).getByRole('checkbox', { name: /Europlan/ }),
  ).toBeDisabled();
  await expect(
    panel(page).getByRole('checkbox', { name: /Pausad plan/ }),
  ).toBeDisabled();
  await select(page);
  const month = page.getByLabel('Sparmånad', { exact: true });
  await expect(month).toHaveAttribute('type', 'text');
  await month.fill('2027-');
  await expect(month).toHaveValue('2027-');
  await expect(apply(page)).toBeDisabled();
  await button(page, 'Visa sparmånad').click();
  await expect(panel(page).getByRole('alert')).toContainText('ÅÅÅÅ-MM');
  await month.fill('2027-03');
  await button(page, 'Visa sparmånad').click();
  await expect(
    panel(page).getByRole('checkbox', { name: /Första sparandet/ }),
  ).toBeEnabled();
  await month.fill('2027-04');
  await button(page, 'Visa sparmånad').click();
  await expect(
    panel(page).getByRole('checkbox', { name: /Första sparandet/ }),
  ).toBeDisabled();
});
test('requires a new confirmation after a selected plan changes or becomes ineligible', async ({
  page,
  system,
}) => {
  const { w, a } = await setup(page, system.url);
  await open(page);
  await select(page);
  const changed = await command(
    page,
    system.url,
    planning(w) + '/savings/' + a.id + '/edit',
    change(a, { amount: '1.25' }),
  );
  await apply(page).click();
  await expect(panel(page).getByRole('alert')).toContainText(
    'Underlaget har ändrats',
  );
  await expect(panel(page)).toContainText('1,25 SEK');
  await expect(page.getByLabel('Månadssparande', { exact: true })).toHaveValue(
    '9',
  );
  await command(
    page,
    system.url,
    planning(w) + '/savings/' + a.id + '/edit',
    change(changed, { paused: true }),
  );
  await apply(page).click();
  await expect(
    panel(page).getByRole('checkbox', { name: /Första sparandet/ }),
  ).not.toBeChecked();
  await expect(apply(page)).toBeDisabled();
  await select(page, 'Andra sparandet');
  await apply(page).click();
  await expect(page.getByLabel('Månadssparande', { exact: true })).toHaveValue(
    '0.20',
  );
});
test('blocks overflowing sums but accepts a chosen zero amount', async ({
  page,
  system,
}) => {
  const { w } = await setup(page, system.url);
  await command(
    page,
    system.url,
    planning(w) + '/savings',
    make('Maxbelopp', { amount: '9999999999999.99' }),
  );
  await command(
    page,
    system.url,
    planning(w) + '/savings',
    make('Nollplan', { amount: '0.00' }),
  );
  await open(page);
  await select(page, 'Maxbelopp');
  await select(page);
  await expect(panel(page).getByRole('alert')).toContainText('för stort');
  await expect(apply(page)).toBeDisabled();
  await panel(page)
    .getByRole('checkbox', { name: /Maxbelopp/ })
    .uncheck();
  await panel(page)
    .getByRole('checkbox', { name: /Första sparandet/ })
    .uncheck();
  await select(page, 'Nollplan');
  await apply(page).click();
  await expect(page.getByLabel('Månadssparande', { exact: true })).toHaveValue(
    '0.00',
  );
});
test('reviews a source changed during a held verification and applies it only after a second confirmation', async ({
  page,
  system,
}) => {
  const { w, a } = await setup(page, system.url);
  await open(page);
  await select(page);
  let reached: () => void = () => {},
    release: () => void = () => {};
  const arrived = new Promise<void>((r) => (reached = r)),
    gate = new Promise<void>((r) => (release = r));
  await page.route('**' + planning(w) + '**', async (r) => {
    reached();
    await gate;
    await r.continue();
  });
  await apply(page).click();
  await arrived;
  await command(
    page,
    system.url,
    planning(w) + '/savings/' + a.id + '/edit',
    change(a, { amount: '1.25' }),
  );
  release();
  await expect(panel(page).getByRole('alert')).toContainText(
    'Underlaget har ändrats',
  );
  await expect(panel(page)).toContainText('1,25 SEK');
  await expect(page.getByLabel('Månadssparande', { exact: true })).toHaveValue(
    '9',
  );
  await page.unroute('**' + planning(w) + '**');
  await apply(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByLabel('Månadssparande', { exact: true })).toHaveValue(
    '1.25',
  );
  await expect(
    page.getByRole('region', { name: 'Kopierat underlag', exact: true }),
  ).toContainText('1,25 SEK');
});
test('preserves selection through failed verification and clears source display after manual monthly edits', async ({
  page,
  system,
}) => {
  const { w } = await setup(page, system.url);
  await open(page);
  await select(page);
  await page.route('**' + planning(w) + '**', (r) =>
    r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
  );
  await apply(page).click();
  await expect(panel(page).getByRole('alert')).toBeVisible();
  await expect(panel(page).getByRole('checkbox')).toHaveCount(0);
  await page.unroute('**' + planning(w) + '**');
  let reached: () => void = () => {},
    release: () => void = () => {};
  const arrived = new Promise<void>((r) => (reached = r)),
    gate = new Promise<void>((r) => (release = r));
  await page.route('**' + planning(w) + '**', async (r) => {
    reached();
    await gate;
    await r.continue();
  });
  await panel(page)
    .getByRole('button', { name: 'Försök igen', exact: true })
    .click();
  await arrived;
  try {
    await expect(panel(page).getByRole('checkbox')).toHaveCount(0);
    await expect(panel(page)).not.toContainText('Första sparandet');
    await expect(panel(page)).not.toContainText('0,10 SEK');
    await expect(apply(page)).toBeDisabled();
  } finally {
    release();
  }
  await expect(
    panel(page).getByRole('checkbox', { name: /Första sparandet/ }),
  ).toBeChecked();
  await page.unroute('**' + planning(w) + '**');
  await apply(page).click();
  await expect(
    page.getByRole('region', { name: 'Kopierat underlag', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Årsränta A (%)', { exact: true }).fill('4');
  await expect(
    page.getByRole('region', { name: 'Kopierat underlag', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Månadssparande', { exact: true }).fill('17');
  await expect(
    page.getByRole('region', { name: 'Kopierat underlag', exact: true }),
  ).toHaveCount(0);
});
for (const mode of ['cancel', 'workspace', 'denied'] as const)
  test(
    'late verification cannot replace state after ' + mode,
    async ({ page, system }) => {
      const { w } = await setup(page, system.url);
      let groupWorkspace = '';
      if (mode === 'workspace') {
        const group = await command(page, system.url, '/api/groups', {
          name: 'Importgrupp',
        });
        groupWorkspace = (
          await (
            await page.request.get(system.url + '/api/groups/' + group.id)
          ).json()
        ).workspaceId;
      }
      await open(page);
      await select(page);
      let reached: () => void = () => {},
        release: () => void = () => {},
        finished: () => void = () => {};
      const arrived = new Promise<void>((r) => (reached = r)),
        gate = new Promise<void>((r) => (release = r)),
        delivered = new Promise<void>((r) => (finished = r));
      await page.route('**' + planning(w) + '**', async (r) => {
        const response = await r.fetch();
        reached();
        await gate;
        await r.fulfill({ response }).catch(() => {});
        finished();
      });
      await apply(page).click();
      await arrived;
      if (mode === 'cancel') {
        await button(page, 'Avbryt hämtning').click();
        await page.getByLabel('Månadssparande', { exact: true }).fill('321');
      }
      if (mode === 'workspace') {
        await page.evaluate(() => {
          document.documentElement.dataset.importDocument = 'original';
        });
        await page
          .getByRole('link', { name: 'Byt arbetsyta', exact: true })
          .click();
        await page
          .getByRole('combobox', { name: 'Visa arbetsyta' })
          .selectOption(groupWorkspace);
        await page
          .locator(
            'article a[href="/workspaces/' + groupWorkspace + '/finance"]',
          )
          .click();
        await page
          .getByRole('link', { name: 'Kapitalscenarier', exact: true })
          .click();
        await page.getByLabel('Månadssparande', { exact: true }).fill('321');
      }
      if (mode === 'denied') {
        await page.route('**/api/overview/' + w, (r) =>
          r.fulfill({ status: 404, json: { code: 'NOT_FOUND' } }),
        );
        await page.evaluate(() => {
          window.dispatchEvent(new Event('offline'));
          window.dispatchEvent(new Event('online'));
        });
        await expect(
          page.getByLabel('Månadssparande', { exact: true }),
        ).toHaveCount(0);
      }
      release();
      await delivered;
      await page.evaluate(
        () =>
          new Promise<void>((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          ),
      );
      if (mode === 'denied')
        await expect(
          page.getByLabel('Månadssparande', { exact: true }),
        ).toHaveCount(0);
      else
        await expect(
          page.getByLabel('Månadssparande', { exact: true }),
        ).toHaveValue('321');
      if (mode === 'workspace')
        await expect(page.locator('html')).toHaveAttribute(
          'data-import-document',
          'original',
        );
      await expect(
        page.getByRole('region', { name: 'Kopierat underlag', exact: true }),
      ).toHaveCount(0);
    },
  );

test('retries the latest requested month and resets the previous selection only after recovery', async ({
  page,
  system,
}) => {
  const { w } = await setup(page, system.url);
  await open(page);
  for (const month of ['2027-02', '2027-03']) {
    await select(page);
    await page.route('**' + planning(w) + '**', (r) =>
      r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
    );
    await page.getByLabel('Sparmånad', { exact: true }).fill(month);
    await button(page, 'Visa sparmånad').click();
    await expect(panel(page).getByRole('alert')).toBeVisible();
    await expect(panel(page).getByRole('checkbox')).toHaveCount(0);
    await page.unroute('**' + planning(w) + '**');
    const request = page.waitForRequest(
      (r) => r.method() === 'GET' && new URL(r.url()).pathname === planning(w),
    );
    await button(page, 'Försök igen').click();
    expect(new URL((await request).url()).searchParams.get('month')).toBe(
      month,
    );
    await expect(page.getByLabel('Sparmånad', { exact: true })).toHaveValue(
      month,
    );
    await expect(panel(page)).toContainText('Underlag för ' + month);
    await expect(
      panel(page).getByRole('checkbox', { name: /Första sparandet/ }),
    ).not.toBeChecked();
    await expect(apply(page)).toBeDisabled();
    await expect(
      page.getByLabel('Månadssparande', { exact: true }),
    ).toHaveValue('9');
  }
  await select(page);
  await apply(page).click();
  await expect(page.getByLabel('Månadssparande', { exact: true })).toHaveValue(
    '0.10',
  );
});
test('retries an initial savings read without a previous successful month', async ({
  page,
  system,
}) => {
  const { w } = await setup(page, system.url);
  const current = await (
    await page.request.get(system.url + planning(w))
  ).json();
  await page.route('**' + planning(w) + '**', (r) =>
    r.fulfill({ status: 503, json: { code: 'UNAVAILABLE' } }),
  );
  await button(page, 'Hämta från sparplaner').click();
  await expect(panel(page).getByRole('alert')).toBeVisible();
  await expect(panel(page).getByRole('checkbox')).toHaveCount(0);
  await page.unroute('**' + planning(w) + '**');
  await button(page, 'Försök igen').click();
  await expect(page.getByLabel('Sparmånad', { exact: true })).toHaveValue(
    current.context.month,
  );
  await expect(panel(page).getByRole('checkbox')).toHaveCount(2);
  await expect(apply(page)).toBeDisabled();
});
