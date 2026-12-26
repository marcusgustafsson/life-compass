import { generateKeyPairSync } from 'node:crypto';
import { importJWK, jwtVerify } from 'jose';
import { expect, it, vi } from 'vitest';
import { createPushSender } from './push';

const jwk = generateKeyPairSync('ec', {
  namedCurve: 'P-256',
}).privateKey.export({ format: 'jwk' });
const endpoint = 'https://web.push.apple.com/fictional-device';
const sender = (fetch: typeof globalThis.fetch) =>
  createPushSender({
    privateKey: jwk.d!,
    subject: 'https://samtid.example',
    fetch,
  });
it('sends an empty VAPID-signed request so no reminder content reaches the push service', async () => {
  const fetch = vi.fn(async () => new Response(null, { status: 201 }));
  await expect(sender(fetch)(endpoint)).resolves.toBe('sent');
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe(endpoint);
  expect(init).toMatchObject({ method: 'POST', redirect: 'error' });
  expect(init.body).toBeUndefined();
  const headers = init.headers as Record<string, string>;
  expect(headers.TTL).toBe('86400');
  const [, token, key] = /^vapid t=([^,]+), k=(.+)$/.exec(
    headers.Authorization!,
  )!;
  const point = Buffer.from(key!, 'base64url');
  expect(point).toHaveLength(65);
  expect(point.subarray(1, 33).toString('base64url')).toBe(jwk.x);
  const { payload } = await jwtVerify(
    token!,
    await importJWK({ kty: 'EC', crv: 'P-256', x: jwk.x!, y: jwk.y! }, 'ES256'),
    { audience: 'https://web.push.apple.com' },
  );
  expect(payload.sub).toBe('https://samtid.example');
  expect(payload.exp! - Date.now() / 1000).toBeLessThanOrEqual(24 * 3600);
});
it('reports expired devices, keeps failures generic and never contacts other hosts', async () => {
  for (const [status, result] of [
    [404, 'gone'],
    [410, 'gone'],
    [403, 'failed'],
    [500, 'failed'],
  ] as const)
    await expect(
      sender(async () => new Response(null, { status }))(endpoint),
    ).resolves.toBe(result);
  await expect(
    sender(async () => {
      throw new Error('private network detail');
    })(endpoint),
  ).resolves.toBe('failed');
  const fetch = vi.fn();
  await expect(sender(fetch)('https://internal.test/hook')).resolves.toBe(
    'gone',
  );
  expect(fetch).not.toHaveBeenCalled();
  expect(() =>
    createPushSender({
      privateKey: 'short',
      subject: 'https://samtid.example',
    }),
  ).toThrow();
  expect(() =>
    createPushSender({ privateKey: jwk.d!, subject: 'samtid' }),
  ).toThrow();
});
