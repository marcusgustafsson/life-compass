import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { buildPrototype } from '../infrastructure/beta/prototype';
let html: string;
test.beforeAll(async () => {
  html = await buildPrototype();
});
test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) =>
    route.request().url() === 'http://localhost/ansvar.html'
      ? route.fulfill({ contentType: 'text/html', body: html })
      : route.abort(),
  );
  await page.goto('http://localhost/ansvar.html');
});
const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true });
async function check(p: Page) {
  expect(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll('dialog[open]')).every(
          (node) => node.scrollWidth <= node.clientWidth,
        ),
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
}
test('delegating, inspecting the distribution and agreeing a change from the guide', async ({
  page: p,
}) => {
  await expect(
    p.getByRole('heading', { name: 'Ansvarsområden', level: 1 }),
  ).toBeVisible();
  await check(p);
  await button(p, 'Ändra Matinköp').click();
  await p.getByLabel('Utförande', { exact: true }).selectOption('both');
  await button(p, 'Spara område').click();
  await button(p, 'Balans').click();
  await check(p);
  await button(p, 'Mentalt ansvar · Alexandra 10 områden').click();
  await expect(p.getByRole('dialog')).toContainText('Matinköp');
  await p.keyboard.press('Escape');
  await button(p, 'Utförande · Gemensamt 10 områden').click();
  await expect(p.getByRole('dialog')).toContainText('Matinköp');
  await p.keyboard.press('Escape');
  await button(p, 'Områden').click();
  await p.getByLabel('Sök område').fill('Matinköp');
  await button(p, 'Gå igenom tillsammans').click();
  await button(p, 'Starta genomgång').click();
  await check(p);
  await button(p, 'Fördela annorlunda').click();
  await p
    .getByRole('group', { name: 'Vem håller koll framöver?' })
    .getByRole('button', { name: 'Marcus' })
    .click();
  await button(p, 'Visa sammanställning').click();
  await expect(p.getByRole('dialog')).toContainText('Matinköp');
  await button(p, 'Bekräfta fördelningen').click();
  await button(p, 'Ändra Matinköp').click();
  await expect(p.getByLabel('Mentalt ansvar', { exact: true })).toHaveValue(
    'marcus',
  );
});
test('private ratings stay out of joint planning, including after withdrawal', async ({
  page: p,
}) => {
  await button(p, 'Veckoreflektion').click();
  await p
    .getByRole('group', { name: 'Hur har din mentala belastning varit?' })
    .getByRole('radio', { name: /^5/ })
    .check();
  await p.getByLabel('Vad skulle hjälpa dig?').fill('Min egen anteckning');
  await p.getByLabel('Dela mental belastning med Marcus').check();
  await button(p, 'Spara reflektion').click();
  await p.getByLabel('Visa som').selectOption('marcus');
  await button(p, 'Veckoplanering').click();
  await expect(p.getByText('Mental belastning · 5 av 5')).toBeVisible();
  await expect(p.locator('body')).not.toContainText('Min egen anteckning');
  await check(p);
  await p.getByLabel('Visa som').selectOption('alex');
  await button(p, 'Veckoreflektion').click();
  await button(p, 'Återkalla delning').click();
  await p.getByLabel('Visa som').selectOption('marcus');
  await button(p, 'Veckoplanering').click();
  await expect(p.locator('body')).not.toContainText(
    'Mental belastning · 5 av 5',
  );
  await expect(p.locator('body')).not.toContainText('Min egen anteckning');
});
test('a mental-only area can be added, paused and reviewed without inventing a task', async ({
  page: p,
}) => {
  await button(p, '+ Nytt område').click();
  await p.getByLabel('Namn på området').fill('Skolans utskick');
  await p.getByLabel('Ansvarig för alla delar').selectOption('marcus');
  await p.getByLabel('Dela upp ansvaret').check();
  await expect(p.getByLabel('Planeringsansvar', { exact: true })).toHaveValue(
    'marcus',
  );
  await p.getByLabel('Utförande', { exact: true }).selectOption('skip');
  await button(p, 'Spara område').click();
  await p.getByLabel('Sök område').fill('Skolans');
  await button(p, 'Gå igenom tillsammans').click();
  await button(p, 'Starta genomgång').click();
  await button(p, 'Pausa').click();
  await button(p, 'Fortsätt genomgången').click();
  await expect(p.getByRole('dialog')).toContainText('Skolans utskick');
  await p.keyboard.press('Escape');
  await button(p, 'Veckoplanering').click();
  await expect(p.locator('main')).not.toContainText('Skolans utskick');
});
test('a suggested break is confirmed once, editable in the calendar and leaves ownership intact', async ({
  page: p,
}) => {
  await button(p, 'Vår riktning').click();
  await check(p);
  await button(p, 'Boka tid · Promenad').click();
  await button(p, 'Lägg i kalendern').click();
  await button(p, 'Ändra 18:00 · Promenad Alexandra').click();
  await p.getByLabel('Tid', { exact: true }).fill('17:30');
  await button(p, 'Spara tillfälle').click();
  await expect(button(p, 'Ändra 17:30 · Promenad Alexandra')).toHaveCount(1);
  await expect(p.locator('main')).toContainText('17:30');
  await button(p, 'Ändra 17:00 · Matinköp Marcus').click();
  await p.getByLabel('Vem gör det den här gången?').selectOption('alex');
  await button(p, 'Spara tillfälle').click();
  await button(p, 'Områden').click();
  await button(p, 'Ändra Matinköp').click();
  await expect(p.getByLabel('Utförande', { exact: true })).toHaveValue(
    'marcus',
  );
});
test('the guide keeps keyboard focus and the primary action has room around its text', async ({
  page: p,
}) => {
  const start = button(p, 'Gå igenom tillsammans');
  expect(
    await start.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft)),
  ).toBeGreaterThanOrEqual(10);
  await start.click();
  await button(p, 'Starta genomgång').click();
  const choice = p
    .getByRole('group', { name: 'Vem genomför det?' })
    .getByRole('button', { name: 'Gemensamt' });
  await choice.press('Enter');
  await expect(choice).toBeFocused();
  await expect(choice).toBeInViewport();
});
test('a shared request links an area to a review of this week only and can be withdrawn from all perspectives', async ({
  page: p,
}) => {
  await button(p, 'Veckoreflektion').click();
  await check(p);
  await p
    .getByRole('group', { name: 'Hur har din mentala belastning varit?' })
    .getByRole('radio', { name: /^5/ })
    .check();
  await p.getByLabel('Koppla ett område').selectOption('food');
  await p.getByLabel('Dela mental belastning med Marcus').check();
  await p.getByLabel('Dela område med Marcus').check();
  await button(p, 'Spara reflektion').click();
  await button(p, 'Veckoplanering').click();
  await button(p, 'Se över fördelningen').click();
  await expect(p.getByRole('dialog')).toContainText('Matinköp');
  await expect(p.getByRole('dialog')).not.toContainText('Fritidsaktiviteter');
  await p
    .getByRole('dialog', { name: 'Se över fördelningen' })
    .getByRole('button', { name: 'Ändra Matinköp', exact: true })
    .click();
  await expect(p.getByLabel('Vem gör det den här gången?')).toBeVisible();
  await button(p, 'Avbryt').click();
  await button(p, 'Balans').click();
  await p.getByLabel('Självskattning').selectOption('mental');
  await button(p, 'Alexandra · Mental belastning · v. 50 5/5').click();
  await expect(p.getByRole('dialog')).toContainText('Matinköp');
  await p.keyboard.press('Escape');
  await button(p, 'Veckoreflektion').click();
  await button(p, 'Återkalla delning').click();
  await button(p, 'Balans').click();
  await p.getByLabel('Självskattning').selectOption('mental');
  await expect(
    button(p, 'Alexandra · Mental belastning · v. 50 – Inget svar'),
  ).toBeDisabled();
  await button(p, 'Veckoplanering').click();
  await expect(button(p, 'Se över fördelningen')).toHaveCount(0);
});
test('a first review can start with blank roles and leaves existing decisions alone until confirmed', async ({
  page: p,
}) => {
  await button(p, 'Gå igenom tillsammans').click();
  await p.getByLabel('Fördela för första gången').check();
  await button(p, 'Starta genomgång').click();
  const holder = p.getByRole('group', {
    name: 'Vem håller vanligtvis koll på detta idag?',
  });
  await expect(
    holder.getByRole('button', { name: 'Bestäm senare' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await holder.getByRole('button', { name: 'Marcus' }).click();
  await button(p, 'Nästa område').click();
  await button(p, 'Pausa').click();
  await button(p, 'Ändra Matinköp').click();
  await expect(p.getByLabel('Mentalt ansvar', { exact: true })).toHaveValue(
    'alex',
  );
  await button(p, 'Avbryt').click();
  await button(p, 'Fortsätt genomgången').click();
  await expect(p.getByRole('dialog')).toContainText('Barnens vinterkläder');
  await button(p, 'Nästa område').click();
  await button(p, 'Visa sammanställning').click();
  await button(p, 'Bekräfta fördelningen').click();
  await button(p, 'Ändra Matinköp').click();
  await expect(p.getByLabel('Ansvarig för alla delar')).toHaveValue('marcus');
});
test('a private high value suggests a conversation only to me and editing a shared answer makes it private again', async ({
  page: p,
}) => {
  await button(p, 'Veckoreflektion').click();
  const q = p.getByRole('group', {
    name: 'Hur har din totala belastning varit den här veckan?',
  });
  await q.getByRole('radio', { name: /^4/ }).check();
  await button(p, 'Spara reflektion').click();
  await expect(p.getByRole('status')).toHaveText('Reflektionen är sparad.', {
    timeout: 1400,
  });
  await button(p, 'Se nästa veckas plan').click();
  await expect(button(p, 'Se över fördelningen')).toHaveCount(0);
  await button(p, 'Veckoreflektion').click();
  await p.getByLabel('Dela total belastning med Marcus').check();
  await button(p, 'Spara reflektion').click();
  await q.getByRole('radio', { name: /^5/ }).check();
  await expect(
    p.getByLabel('Dela total belastning med Marcus'),
  ).not.toBeChecked();
  await button(p, 'Spara reflektion').click();
  await button(p, 'Veckoplanering').click();
  await expect(button(p, 'Se över fördelningen')).toHaveCount(0);
});
test('duplicate names are rejected and historical area counts stay stable when current roles change', async ({
  page: p,
}) => {
  await button(p, '+ Nytt område').click();
  await p.getByLabel('Namn på området').fill(' Matinköp ');
  await button(p, 'Spara område').click();
  await expect(p.getByRole('alert')).toContainText('finns redan');
  await button(p, 'Avbryt').click();
  await button(p, 'Balans').click();
  const prior = p.getByRole('button', { name: /^v. 47 · Alexandra/ });
  const before = await prior.innerText();
  await button(p, 'Mentalt ansvar · Alexandra 10 områden').click();
  await p
    .getByRole('dialog')
    .getByRole('button', { name: 'Ändra Matinköp' })
    .click();
  await p.getByLabel('Mentalt ansvar', { exact: true }).selectOption('marcus');
  await button(p, 'Spara område').click();
  await expect(button(p, 'Mentalt ansvar · Alexandra 9 områden')).toBeVisible();
  await expect(prior).toHaveText(before.replaceAll('\n', ' '), {
    useInnerText: true,
  });
  await prior.click();
  await expect(p.getByRole('dialog')).toContainText('Matinköp');
});

test('keyboard focus marks cards and guide destinations without framing the surface', async ({
  page: p,
}) => {
  await button(p, 'Veckoplanering').press('Enter');
  const card = button(p, 'Ändra 17:00 · Matinköp Marcus');
  await card.focus();
  await expect(card).toBeFocused();
  await expect(card).toHaveCSS('outline-style', 'none');
  await expect(card).toHaveCSS('box-shadow', /4px 0px 0px 0px inset/);
  await p.emulateMedia({ forcedColors: 'active' });
  await expect(card).toHaveCSS('outline-style', 'solid');
  await p.emulateMedia({ forcedColors: 'none' });
  await button(p, 'Områden').press('Enter');
  await button(p, 'Gå igenom tillsammans').press('Enter');
  const first = p.getByLabel('Fördela för första gången');
  await first.focus();
  await expect(first).toHaveCSS('outline-style', 'solid');
  await expect(first).toHaveCSS('outline-width', '3px');
  await button(p, 'Starta genomgång').press('Enter');
  const heading = p.locator('dialog h3[tabindex="-1"]');
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS('outline-style', 'none');
  await expect(heading).toHaveCSS('text-decoration-line', 'underline');
  await p.keyboard.press('Escape');
  await p.getByLabel('Sök område').focus();
  await expect(p.getByLabel('Sök område')).toHaveCSS('outline-width', '3px');
});
