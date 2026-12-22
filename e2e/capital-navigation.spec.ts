import { test, expect } from './fixtures';
test('keeps the two finance planning destinations visually separate and reachable', async ({
  page,
  system,
}) => {
  const command = async (path: string, data: object) => {
    const session = await (
      await page.request.get(system.url + '/api/session')
    ).json();
    const response = await page.request.post(system.url + path, {
      headers: { origin: system.url, 'x-csrf-token': session.csrfToken },
      data,
    });
    expect(response.ok()).toBe(true);
  };
  await command('/api/development/accounts', {
    email: 'capital-navigation@example.test',
    displayName: 'Navigation',
  });
  await command('/api/onboarding', {});
  const { user } = await (
    await page.request.get(system.url + '/api/session')
  ).json();
  await page.goto(
    system.url + '/workspaces/' + user.personalWorkspaceId + '/finance',
  );
  const a = page.getByRole('link', { name: 'Kapitalscenarier', exact: true });
  const b = page.getByRole('link', {
    name: 'Sparande och utgifter',
    exact: true,
  });
  await expect(a).toBeVisible();
  await expect(b).toBeVisible();
  const first = (await a.boundingBox())!,
    second = (await b.boundingBox())!;
  const horizontal = Math.max(
    0,
    first.x - second.x - second.width,
    second.x - first.x - first.width,
  );
  const vertical = Math.max(
    0,
    first.y - second.y - second.height,
    second.y - first.y - first.height,
  );
  expect(Math.max(horizontal, vertical)).toBeGreaterThanOrEqual(8);
  await a.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Kapitalscenarier', exact: true }),
  ).toBeVisible();
});
