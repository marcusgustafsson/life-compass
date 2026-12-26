import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { register } from './register';

const invitationNote = 'Använd samma e-postadress som inbjudan är avsedd för.';
const signIn = (page: Page) =>
  page.getByRole('link', { name: 'Logga in eller skapa konto' });

async function reflect(page: Page) {
  await page
    .getByRole('link', { name: 'Ny reflektion', exact: true })
    .press('Enter');
  await page
    .getByRole('button', { name: 'Använd nio startområden' })
    .press('Enter');
  await page.getByLabel('Rubrik', { exact: true }).fill('Min vinter');
  await page.getByLabel('Familj', { exact: true }).check();
  await page.getByLabel('Nöjdhet (1–10)').fill('6');
  await page.getByLabel('Egna tankar').fill('Min privata anteckning');
  await page.getByLabel('Möjligt nästa steg').fill('Ring mormor');
  await page.getByRole('button', { name: 'Spara reflektion' }).press('Enter');
}

test('ordinary sign-in returns to the overview without suggesting an invitation', async ({
  page,
  system,
}) => {
  await page.goto(system.url + '/overview');
  await expect(signIn(page)).toBeVisible();
  await expect(page.locator('main')).not.toContainText(invitationNote);
  await signIn(page).press('Enter');
  await register(page, 'solo@example.test', 'Kim');
  await expect(page).toHaveURL(system.url + '/overview');
  await expect(
    page.getByRole('region', { name: 'Checklista', exact: true }),
  ).toBeVisible();
});

test('a new user can start privately and turn a reflection into their first task without a group', async ({
  page,
  system,
}, info) => {
  await page.goto(system.url + '/account');
  await register(page, 'first@example.test', 'Alex');
  await expect(
    page.getByText('Du är inte med i någon grupp ännu.'),
  ).toBeVisible();
  const personal = page.getByRole('link', {
    name: 'Öppna Mitt liv',
    exact: true,
  });
  await expect(personal).toBeVisible();
  await page.screenshot({ path: info.outputPath('start.png'), fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await personal.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
  ).toBeVisible();
  await reflect(page);
  await page.getByRole('button', { name: 'Planera nästa steg' }).press('Enter');
  const panel = page.getByRole('region', { name: 'Planera nästa steg' });
  await panel.getByLabel('Skapa som').selectOption({ label: 'Uppgift' });
  await panel.getByRole('button', { name: 'Skapa uppgift' }).press('Enter');
  await panel.getByRole('link', { name: 'Öppna uppgifter' }).press('Enter');
  await expect(
    page.getByRole('article', { name: 'Ring mormor' }),
  ).toBeVisible();
  await expect(page.locator('main')).not.toContainText(
    'Min privata anteckning',
  );
});

const checklist = (page: Page) =>
  page.getByRole('region', { name: 'Checklista', exact: true });
async function addTask(page: Page, title: string) {
  const list = checklist(page);
  await list.getByLabel('Ny uppgift').fill(title);
  await list.getByLabel('Ny uppgift').press('Enter');
  await expect(list.getByRole('checkbox', { name: title })).toBeVisible();
}
async function choose(page: Page, label: string, heading: string) {
  await page
    .getByRole('combobox', { name: 'Visa arbetsyta' })
    .selectOption({ label });
  await expect(
    page.getByRole('heading', { name: heading, level: 1, exact: true }),
  ).toBeVisible();
}

test('two new members keep private plans separate, collaborate on a task and revoke a selected insight', async ({
  page,
  browser,
  system,
}, info) => {
  test.setTimeout(60_000);
  const member = await browser.newPage({
    viewport: info.project.use.viewport ?? null,
  });
  const groupLink = (p: Page) =>
    p.getByRole('link', { name: 'Öppna gruppens överblick' });
  const task = 'Planera söndagsmiddag';
  const privateText =
    /Min vinter|Min privata anteckning|Ring mormor|Boka gitarrlektion/;
  try {
    await page.goto(system.url + '/account');
    await register(page, 'alex@example.test', 'Alex');
    await page.getByLabel('Gruppens namn').fill('Hemma');
    await page.getByRole('button', { name: 'Skapa grupp' }).click();
    await page.getByLabel('Mottagarens e-post').fill('bea@example.test');
    await page.getByRole('button', { name: 'Skapa inbjudningslänk' }).click();
    await member.goto(
      await page.getByLabel('Inbjudningslänk', { exact: true }).inputValue(),
    );
    await expect(member.locator('main')).toContainText(invitationNote);
    await signIn(member).press('Enter');
    await register(member, 'bea@example.test', 'Bea');
    await member
      .getByRole('button', { name: 'Acceptera inbjudan' })
      .press('Enter');
    await groupLink(member).click();
    await expect(checklist(member)).toContainText('Alla i gruppen');
    await addTask(member, task);
    await choose(member, 'Mitt liv', 'Mitt liv');
    await expect(checklist(member)).toContainText('Bara du');
    await expect(checklist(member)).not.toContainText(task);
    await addTask(member, 'Boka gitarrlektion');

    await groupLink(page).click();
    const sharedTask = checklist(page).getByRole('checkbox', { name: task });
    await sharedTask.check();
    await expect(sharedTask).toBeChecked();
    await expect(page.locator('main')).not.toContainText(privateText);
    await choose(page, 'Mitt liv', 'Mitt liv');
    await expect(checklist(page)).toContainText('Bara du');
    await expect(checklist(page)).not.toContainText(
      /Planera söndagsmiddag|Boka gitarrlektion/,
    );
    await reflect(page);
    await page.getByRole('button', { name: 'Dela valda delar' }).click();
    const form = page.getByRole('region', { name: 'Välj vad du vill dela' });
    const group = form.getByLabel('Grupp', { exact: true });
    await expect(group.getByRole('option', { name: /^Hemma/ })).toHaveText(
      'Hemma',
    );
    await group.selectOption({ label: 'Hemma' });
    await form
      .getByLabel('Vem får läsa?')
      .selectOption({ label: 'Hela gruppen' });
    await form.getByLabel('Rubrik för delningen').fill('Vår familjetid');
    await form.getByLabel('Familj', { exact: true }).check();
    await form.getByLabel('Nöjdhet (1–10)').check();
    await form.getByRole('button', { name: 'Förhandsvisa delning' }).click();
    const preview = page.getByRole('region', {
      name: 'Förhandsvisning av delningen',
    });
    await expect(preview).toContainText('Nöjdhet (1–10): 6');
    await expect(preview).not.toContainText(privateText);
    await preview.getByRole('button', { name: 'Bekräfta och dela' }).click();
    const saved = page
      .getByRole('status')
      .filter({ hasText: 'Delningen är sparad.' });
    await expect(saved).toBeVisible();
    await saved
      .locator('..')
      .getByRole('link', { name: 'Delade reflektioner', exact: true })
      .click();
    const revoke = page.getByRole('button', { name: 'Återkalla delning' });
    await expect(revoke).toBeVisible();

    await choose(member, 'Vårt liv · Hemma', 'Hemma');
    await checklist(member)
      .getByRole('button', { name: /Visa klara/ })
      .click();
    await expect(
      checklist(member).getByRole('checkbox', { name: task }),
    ).toBeChecked();
    await expect(member.locator('main')).not.toContainText(privateText);
    await member
      .getByRole('link', { name: 'Partnerns delade livshjul' })
      .click();
    const copy = member.getByRole('region', { name: 'Vår familjetid' });
    await expect(copy.getByRole('table')).toContainText('Familj');
    await member.getByText('Visa delade fält').click();
    await expect(
      member.getByText('Nöjdhet (1–10): 6', { exact: true }),
    ).toBeVisible();
    await expect(member.locator('main')).not.toContainText(privateText);
    await revoke.press('Enter');
    await expect(
      page.getByText('Här finns inga delade reflektioner än.'),
    ).toBeVisible();
    await member.getByRole('button', { name: 'Uppdatera delningar' }).click();
    await expect(
      member.getByText('Ingen annan har delat ett livshjul med gruppen än.'),
    ).toBeVisible();
    await expect(copy).toHaveCount(0);
  } finally {
    await member.close();
  }
});
