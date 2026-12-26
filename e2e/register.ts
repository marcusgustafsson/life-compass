import type { Page } from '@playwright/test';
import { expect } from './fixtures';

export async function register(page: Page, email: string, name: string) {
  await expect(
    page.getByRole('heading', { name: 'Lokalt testkonto' }),
  ).toBeVisible();
  await page.getByLabel('Namn').fill(name);
  await page.getByLabel('E-post för testkonto').fill(email);
  await page.getByRole('button', { name: 'Fortsätt med testkonto' }).click();
  await expect(
    page.getByRole('heading', { name: 'Välkommen till Samtid' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Hoppa över' }).click();
}
