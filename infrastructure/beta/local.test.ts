import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
import { betaCookie, localIdentity } from './access';
test('the preview accepts only the two fictional identities and cannot inherit a dev session', () => {
  expect(localIdentity({ email: 'alex@beta.test', displayName: 'Alex' })).toBe(
    true,
  );
  expect(localIdentity({ email: 'sam@beta.test', displayName: 'Sam' })).toBe(
    true,
  );
  expect(
    localIdentity({ email: 'someone@beta.test', displayName: 'Sam' }),
  ).toBe(false);
  expect(localIdentity({ email: 'sam@beta.test', displayName: 'Alex' })).toBe(
    false,
  );
  expect(localIdentity(null)).toBe(false);
  expect(
    betaCookie('kompass-session=dev; kompass-beta=mine; other=hidden'),
  ).toBe('kompass-session=mine');
  expect(betaCookie('kompass-session=dev')).toBe('');
});

test('the local welcome page identifies Samtid with the same mark as the app', () => {
  const page = readFileSync(new URL('./start.html', import.meta.url), 'utf8');
  expect(page).toContain('<title>Samtid · Lokal beta</title>');
  expect(page).toContain('src="/samtid.svg"');
  expect(page).toContain('href="/samtid.svg"');
});
