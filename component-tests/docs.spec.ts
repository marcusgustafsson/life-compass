import { test, expect } from '@playwright/test';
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
