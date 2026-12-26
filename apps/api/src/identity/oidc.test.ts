import { createServer } from 'node:http';
import { once } from 'node:events';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import * as oidc from 'openid-client';
import { it, expect } from 'vitest';
import { oidcProvider } from './oidc';
it('completes code + PKCE with validated issuer, state, nonce and verified email using the maintained OIDC client', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = await exportJWK(publicKey);
  let issuer = '';
  let nonce = '';
  let challenge = '';
  let verified = true;
  const server = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/jwks') {
      res.end(
        JSON.stringify({
          keys: [{ ...jwk, kid: 'fixture-key', alg: 'RS256', use: 'sig' }],
        }),
      );
      return;
    }
    if (req.url === '/token') {
      let body = '';
      for await (const chunk of req) body += String(chunk);
      const params = new URLSearchParams(body);
      if (
        (await oidc.calculatePKCECodeChallenge(
          params.get('code_verifier') ?? '',
        )) !== challenge ||
        params.get('code') !== 'fixture-code'
      ) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'invalid_grant' }));
        return;
      }
      const token = await new SignJWT({
        nonce,
        email: 'alex@example.test',
        email_verified: verified,
        name: 'Alex',
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'fixture-key' })
        .setIssuer(issuer)
        .setSubject('subject-1')
        .setAudience('test-client')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);
      res.end(
        JSON.stringify({
          access_token: 'fixture-access',
          token_type: 'Bearer',
          expires_in: 300,
          id_token: token,
        }),
      );
      return;
    }
    res.statusCode = 404;
    res.end('{}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No address');
  issuer = `http://127.0.0.1:${address.port}`;
  const configuration = new oidc.Configuration(
    {
      issuer,
      authorization_endpoint: issuer + '/authorize',
      token_endpoint: issuer + '/token',
      jwks_uri: issuer + '/jwks',
      response_types_supported: ['code'],
      id_token_signing_alg_values_supported: ['RS256'],
      code_challenge_methods_supported: ['S256'],
    },
    'test-client',
    undefined,
    oidc.None(),
  );
  oidc.allowInsecureRequests(configuration); // Isolated fixture only. Production factory uses HTTPS discovery.
  const provider = oidcProvider(
    {
      mode: 'cognito',
      issuer,
      origin: 'http://localhost:5173',
      secret: 'fictional-test-secret-32-characters',
      clientId: 'test-client',
      cognitoDomain: issuer,
    },
    configuration,
  );
  try {
    const begin = await provider.begin('/groups', false);
    const url = new URL(begin.url);
    nonce = url.searchParams.get('nonce')!;
    challenge = url.searchParams.get('code_challenge')!;
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    const callback = new URL(
      'http://localhost:5173/auth/callback?code=fixture-code&state=' +
        begin.flow.state,
    );
    const result = await provider.complete(callback, begin.flow);
    // The five-minute identity token must not shorten the 90-day application session.
    expect(result.expiresAt).toBeGreaterThan(
      Date.now() + 89 * 24 * 60 * 60 * 1000,
    );
    expect(result.identity).toMatchObject({
      issuer,
      subject: 'subject-1',
      emailVerified: true,
      email: 'alex@example.test',
    });
    await expect(
      provider.complete(
        new URL(
          'http://localhost:5173/auth/callback?code=fixture-code&state=wrong',
        ),
        begin.flow,
      ),
    ).rejects.toThrow();
    nonce = 'different';
    await expect(provider.complete(callback, begin.flow)).rejects.toThrow();
    nonce = begin.flow.nonce;
    verified = false;
    await expect(provider.complete(callback, begin.flow)).rejects.toThrow(
      'Verified identity',
    );
    await expect(
      provider.complete(callback, {
        ...begin.flow,
        createdAt: Date.now() - 11 * 60 * 1000,
      }),
    ).rejects.toThrow('Expired');
    const signup = await provider.begin('/groups', true);
    expect(new URL(signup.url).pathname).toBe('/signup');
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});
