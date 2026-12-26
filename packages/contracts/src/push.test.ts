import { it, expect } from 'vitest';
import { pushSubscriptionInput } from './push';

const parse = (endpoint: unknown) =>
  pushSubscriptionInput.safeParse({ endpoint }).success;
it('accepts only HTTPS endpoints at known browser push services', () => {
  for (const endpoint of [
    'https://web.push.apple.com/QGuQyavXutnMH9RH6OYDQUv9DT0Zb',
    'https://fcm.googleapis.com/fcm/send/abc:DEF_123-x',
    'https://updates.push.services.mozilla.com/wpush/v2/gAAAA',
    'https://db5p.notify.windows.com/w/?token=BQYAAAD%2f',
  ])
    expect(parse(endpoint), endpoint).toBe(true);
  for (const endpoint of [
    'http://web.push.apple.com/token',
    'https://web.push.apple.com/',
    'https://web.push.apple.com@internal.test/token',
    'https://web.push.apple.com:8443/token',
    'https://web.push.apple.com.internal.test/token',
    'https://internal.test/https://web.push.apple.com/token',
    'https://127.0.0.1/token',
    'https://web.push.apple.com/' + 'a'.repeat(2048),
    'https://web.push.apple.com/a b',
    42,
  ])
    expect(parse(endpoint), String(endpoint)).toBe(false);
  expect(
    pushSubscriptionInput.safeParse({
      endpoint: 'https://web.push.apple.com/token',
      keys: { auth: 'unused' },
    }).success,
  ).toBe(false);
});
