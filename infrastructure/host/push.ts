import { createECDH, createPrivateKey, sign } from 'node:crypto';
import { pushEndpoint } from '../../packages/contracts/src/push';
import type { PushSend } from '../../packages/database/src/push';

const encode = (value: string | Buffer) =>
  Buffer.from(value).toString('base64url');
// Web Push without a payload (RFC 8030 with VAPID, RFC 8292): the push service
// learns only that this site has something for the device.
export function createPushSender(options: {
  privateKey: string;
  subject: string;
  fetch?: typeof fetch;
}): PushSend {
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(options.privateKey) ||
    !/^https:\/\/[^/]+$/.test(options.subject)
  )
    throw new Error('Invalid push configuration');
  const curve = createECDH('prime256v1');
  curve.setPrivateKey(Buffer.from(options.privateKey, 'base64url'));
  const point = curve.getPublicKey();
  const key = createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: options.privateKey,
      x: encode(point.subarray(1, 33)),
      y: encode(point.subarray(33)),
    },
  });
  const request = options.fetch ?? fetch;
  return async (endpoint) => {
    // Checked again here: stored data is not trusted to stay on allowed hosts.
    if (!pushEndpoint.safeParse(endpoint).success) return 'gone';
    const unsigned =
      encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) +
      '.' +
      encode(
        JSON.stringify({
          aud: new URL(endpoint).origin,
          exp: Math.floor(Date.now() / 1000) + 12 * 3600,
          sub: options.subject,
        }),
      );
    const token =
      unsigned +
      '.' +
      encode(
        sign('sha256', Buffer.from(unsigned), {
          key,
          dsaEncoding: 'ieee-p1363',
        }),
      );
    try {
      const response = await request(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          TTL: '86400',
          Urgency: 'high',
          Authorization: `vapid t=${token}, k=${encode(point)}`,
        },
      });
      return response.ok
        ? 'sent'
        : [404, 410].includes(response.status)
          ? 'gone'
          : 'failed';
    } catch {
      return 'failed';
    }
  };
}
