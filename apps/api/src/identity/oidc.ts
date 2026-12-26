import * as oidc from 'openid-client';
import type { Identity } from '@kompass/database/groups';
import type { AuthConfig } from './config';
import { sessionLifetime } from './session-store';
import type { Session } from 'fastify';
import { emailAddress } from '@kompass/contracts/accounts';
export interface IdentityProvider {
  begin(
    returnTo: string,
    signup: boolean,
  ): Promise<{ url: string; flow: NonNullable<Session['flow']> }>;
  complete(
    url: URL,
    flow: NonNullable<Session['flow']>,
  ): Promise<{ identity: Identity; expiresAt: number }>;
  logoutUrl(): string;
}
export function oidcProvider(
  config: AuthConfig,
  supplied?: oidc.Configuration,
): IdentityProvider {
  let discovery: Promise<oidc.Configuration> | undefined;
  const get = () =>
    supplied
      ? Promise.resolve(supplied)
      : (discovery ??= oidc
          .discovery(
            new URL(config.issuer!),
            config.clientId!,
            { token_endpoint_auth_method: 'none' },
            oidc.None(),
          )
          .catch((error) => {
            discovery = undefined;
            throw error;
          }));
  return {
    async begin(returnTo, signup) {
      const client = await get();
      const verifier = oidc.randomPKCECodeVerifier();
      const flow = {
        verifier,
        state: oidc.randomState(),
        nonce: oidc.randomNonce(),
        returnTo,
        createdAt: Date.now(),
      };
      const url = oidc.buildAuthorizationUrl(client, {
        redirect_uri: config.origin + '/auth/callback',
        scope: 'openid email profile',
        response_type: 'code',
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: 'S256',
        state: flow.state,
        nonce: flow.nonce,
      });
      if (signup) {
        const signupUrl = new URL(config.cognitoDomain! + '/signup');
        signupUrl.search = url.search;
        return { url: signupUrl.toString(), flow };
      }
      return { url: url.toString(), flow };
    },
    async complete(url, flow) {
      if (Date.now() - flow.createdAt > 10 * 60 * 1000)
        throw new Error('Expired authorization');
      const tokens = await oidc.authorizationCodeGrant(await get(), url, {
        pkceCodeVerifier: flow.verifier,
        expectedState: flow.state,
        expectedNonce: flow.nonce,
        idTokenExpected: true,
      });
      const claims = tokens.claims();
      if (
        !claims ||
        claims.email_verified !== true ||
        claims.iss !== config.issuer
      )
        throw new Error('Verified identity required');
      const email = emailAddress.parse(claims.email);
      return {
        identity: {
          issuer: claims.iss,
          subject: claims.sub,
          email,
          emailVerified: true,
          displayName:
            typeof claims.name === 'string' && claims.name.trim()
              ? claims.name.trim().slice(0, 80)
              : email.split('@')[0]!.slice(0, 80),
        },
        // The identity token only proves the sign-in; the application session outlives it.
        expiresAt: Date.now() + sessionLifetime,
      };
    },
    logoutUrl() {
      const url = new URL(config.cognitoDomain! + '/logout');
      url.searchParams.set('client_id', config.clientId!);
      url.searchParams.set('logout_uri', config.origin + '/account');
      return url.toString();
    },
  };
}
