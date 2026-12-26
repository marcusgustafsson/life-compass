import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

test('invitation form recovers from wrong code and continues to the original invitation', async ({
  page,
  system,
}) => {
  const path = '/join/' + 'F'.repeat(43);
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: {
        mode: 'cognito',
        inviteOnly: true,
        inviteClientId: 'fixture',
        csrfToken: 'fixture',
        user: null,
      },
    }),
  );
  await page.route(
    'https://cognito-idp.eu-north-1.amazonaws.com/**',
    async (route) => {
      const request = route.request();
      const headers = {
        'access-control-allow-origin': system.url,
        'access-control-allow-headers': 'content-type,x-amz-target',
      };
      if (request.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers });
      const op = request.headers()['x-amz-target']?.split('.').pop();
      if (op === 'SignUp')
        return route.fulfill({ headers, json: { UserConfirmed: false } });
      if (request.postDataJSON().ConfirmationCode === '000000')
        return route.fulfill({
          headers,
          status: 400,
          json: { __type: 'CodeMismatchException' },
        });
      return route.fulfill({ headers, json: {} });
    },
  );
  await page.goto(system.url + path);
  await page
    .getByLabel('E-postadress', { exact: true })
    .fill('guest@example.test');
  await page.getByLabel('Välj lösenord').fill('Fictional-123456!');
  const accessibility = async () => {
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  };
  await accessibility();
  await page.getByRole('button', { name: 'Skapa konto' }).click();
  const code = page.getByLabel('Kod från mejlet');
  await code.fill('000000');
  await code.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Koden stämmer inte');
  await accessibility();
  await page.getByRole('button', { name: 'Skicka ny kod' }).click();
  await expect(page.getByText('En ny kod har skickats.')).toBeVisible();
  await code.fill('123456');
  await code.press('Enter');
  await expect(
    page.getByRole('link', { name: 'Logga in och fortsätt' }),
  ).toHaveAttribute(
    'href',
    '/auth/start?intent=login&returnTo=' + encodeURIComponent(path),
  );
  await accessibility();
});
