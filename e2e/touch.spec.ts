import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { command, login } from './wheel-fixtures';

test.use({ hasTouch: true });

async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test('distinguishes workspace cards and exposes only the requested directory in a combined overview', async ({
  page,
  system,
}, info) => {
  await login(page, system.url, 'cards@example.test');
  for (let i = 0; i < 2; i++)
    await command(page, system.url, '/api/groups', { name: 'Vännerna' });
  await page.goto(system.url + '/overview');
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(3);
  await expect(cards.getByText('Alla verktyg', { exact: true })).toHaveCount(3);
  const selector = page.getByRole('combobox', { name: 'Visa arbetsyta' });
  const groups = selector.getByRole('option', { name: /Vårt liv · Vännerna/ });
  await expect(groups).toHaveCount(2);
  const option = groups.last();
  const id = await option.evaluate((node: HTMLOptionElement) => node.value);
  const label = (await option.innerText()).replace('Vårt liv · ', '');
  const chosen = page.getByRole('article', { name: label, exact: true });
  await expect(chosen).toBeVisible();
  await expect(
    cards.getByRole('link', { name: 'Livshjul', exact: true }),
  ).toHaveCount(0);
  await expect(
    chosen.getByRole('link', { name: 'Öppna arbetsytan' }),
  ).toHaveAttribute('href', '/overview/' + id);
  await fits(page);
  const checklist = page.getByRole('region', {
    name: 'Checklista',
    exact: true,
  });
  const draft = checklist.getByLabel('Ny uppgift');
  await draft.fill('Privat utkast');
  const list = checklist.getByLabel('Lista för');
  const privateScope = await list.inputValue();
  await chosen.screenshot({ path: info.outputPath('workspace.png') });
  const summary = chosen.getByText('Alla verktyg', { exact: true });
  await expect(summary).toHaveAccessibleName('Alla verktyg för ' + label);
  await summary.tap();
  await expect(draft).toHaveValue('Privat utkast');
  await expect(list).toHaveValue(privateScope);
  await expect(selector).toHaveValue('all');
  const wheel = chosen.getByRole('link', { name: 'Livshjul', exact: true });
  await expect(wheel).toHaveAttribute('href', '/workspaces/' + id + '/wheel');
  await expect(
    cards.getByRole('link', { name: 'Livshjul', exact: true }),
  ).toHaveCount(1);
  await summary.press('Enter');
  await expect(wheel).toBeHidden();
  await summary.press('Space');
  await wheel.tap();
  await expect(
    page.getByRole('combobox', { name: 'Visa arbetsyta' }),
  ).toHaveValue(id);
  await expect(
    page.getByRole('heading', { name: 'Livshjul', level: 1 }),
  ).toBeInViewport();
  await fits(page);
});

const phone = (project: string) =>
  project === 'mobile'
    ? { width: 320, height: 740 }
    : { width: 390, height: 844 };

test.describe('phone navigation', () => {
  test.use({ isMobile: true });
  test('keeps planning in reach and touch targets large in both menu densities', async ({
    page,
    system,
  }, info) => {
    const size = phone(info.project.name);
    await page.setViewportSize(size);
    const actor = await login(page, system.url, 'touch@example.test');
    await page.goto(system.url + '/overview/' + actor.personalWorkspaceId);
    await expect(
      page.getByRole('heading', { name: 'Mitt liv', level: 1 }),
    ).toBeVisible();
    const toggle = page.getByRole('button', { name: 'Meny', exact: true });
    const nav = page.getByRole('navigation', { name: 'Huvudnavigation' });
    const link = (name: string) => nav.getByRole('link', { name, exact: true });
    const open = async () => {
      await toggle.tap();
      await expect(link('Livshjulet')).toBeVisible();
      await fits(page);
      await expect(link('Mål')).toBeInViewport({ ratio: 1 });
      const small = await nav
        .getByRole('link')
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => node.getBoundingClientRect().height < 44)
            .map((node) => node.textContent),
        );
      expect(small).toEqual([]);
    };
    await open();
    await page.screenshot({ path: info.outputPath('menu.png') });
    await link('Min profil').tap();
    await page.getByLabel('Kompakt meny').tap();
    await open();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await link('Livshjulet').tap();
    await expect(nav).toBeHidden();
    await expect(
      page.getByRole('heading', { name: 'Livshjul', level: 1 }),
    ).toBeInViewport();
    const help = page.getByRole('button', { name: 'Hjälp med Livshjulet' });
    await help.tap();
    await expect(
      page.getByRole('region', { name: 'Livshjulet', exact: true }),
    ).toBeVisible();
    await page.setViewportSize({ width: size.height, height: size.width });
    await fits(page);
    await page.setViewportSize(size);
    await help.tap();
    await expect(help).toHaveAttribute('aria-expanded', 'false');
  });

  test('opens the right help by touch at every planning destination without losing the workspace', async ({
    page,
    system,
  }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize(phone(info.project.name));
    const actor = await login(page, system.url, 'guide@example.test');
    await command(page, system.url, '/api/groups', { name: 'Hemma' });
    await page.goto(system.url + '/overview');
    const selector = page.getByRole('combobox', { name: 'Visa arbetsyta' });
    const group = info.project.name === 'mobile';
    const [scope] = await selector.selectOption({
      label: group ? 'Vårt liv · Hemma' : 'Mitt liv',
    });
    if (!group) expect(scope).toBe(actor.personalWorkspaceId);
    await expect(
      page.getByRole('heading', {
        name: group ? 'Hemma' : 'Mitt liv',
        level: 1,
      }),
    ).toBeVisible();
    const menu = page.getByRole('button', { name: 'Meny', exact: true });
    const nav = page.getByRole('navigation', { name: 'Huvudnavigation' });
    for (const name of [
      'Veckoplanering',
      'Kalender',
      'Uppgifter',
      'Mat & inköp',
      'Projekt',
      'Påminnelser',
      'Återkommande',
      'Mående & behov',
      'Livskompassen',
      'Övningar',
      'Livshjulet',
      'Årshjulet',
      'Mål',
      'Ekonomi',
      'Delade reflektioner',
      'Överblick',
    ]) {
      await test.step(name, async () => {
        await menu.tap();
        await nav
          .getByRole('link', {
            name: name === 'Uppgifter' ? 'Uppgifter & checklistor' : name,
            exact: true,
          })
          .tap();
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        const help = page.getByRole('button', {
          name: 'Hjälp med ' + name,
          exact: true,
        });
        await expect(help).toHaveAttribute('aria-expanded', 'false');
        await expect(selector).toHaveValue(scope!);
        await expect(
          page.getByRole('heading', { level: 1 }).first(),
        ).toBeVisible();
        await help.tap();
        await expect(
          page
            .getByRole('region', { name, exact: true })
            .filter({ hasText: 'Börja här' }),
        ).toContainText('Bra att veta');
        await fits(page);
        await help.tap();
      });
    }
  });
});
