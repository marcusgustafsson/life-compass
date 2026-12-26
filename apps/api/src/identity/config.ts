import { randomBytes } from 'node:crypto';
export interface AuthConfig {
  mode: 'disabled' | 'development' | 'cognito';
  origin: string;
  secret: string;
  issuer?: string;
  clientId?: string;
  inviteSignup?: boolean;
  cognitoDomain?: string;
  pushPublicKey?: string | undefined;
}
export function authConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const mode = env.AUTH_MODE ?? 'disabled';
  const local = env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
  if (
    !['disabled', 'development', 'cognito'].includes(mode) ||
    (!local && mode !== 'cognito')
  )
    throw new Error(
      'Configured Cognito authentication is required outside development/test',
    );
  const origin = new URL(env.PUBLIC_ORIGIN ?? 'http://localhost:5173');
  if (
    origin.origin !== origin.href.replace(/\/$/, '') ||
    (!local && origin.protocol !== 'https:') ||
    !['http:', 'https:'].includes(origin.protocol)
  )
    throw new Error('Invalid PUBLIC_ORIGIN');
  const secret =
    env.SESSION_SECRET ?? (local ? randomBytes(48).toString('base64url') : '');
  if (secret.length < 32)
    throw new Error('SESSION_SECRET must contain at least 32 characters');
  // Public half only; the reminder worker alone holds the private key.
  const pushPublicKey = env.VAPID_PUBLIC_KEY || undefined;
  if (pushPublicKey && !/^B[A-Za-z0-9_-]{86}$/.test(pushPublicKey))
    throw new Error('VAPID_PUBLIC_KEY must be an uncompressed P-256 point');
  if (mode !== 'cognito')
    return {
      mode: mode as AuthConfig['mode'],
      origin: origin.origin,
      secret,
      pushPublicKey,
    };
  const issuer = env.COGNITO_ISSUER ?? '';
  const cognitoDomain = env.COGNITO_DOMAIN ?? '';
  if (
    !/^https:\/\/cognito-idp\.[a-z0-9-]+\.amazonaws\.com\/[a-zA-Z0-9_-]+$/.test(
      issuer,
    ) ||
    !/^https:\/\/[a-z0-9-]+\.auth\.[a-z0-9-]+\.amazoncognito\.com$/.test(
      cognitoDomain,
    ) ||
    !env.COGNITO_CLIENT_ID
  )
    throw new Error(
      'Cognito issuer, managed login domain and public client ID required',
    );
  return {
    mode: 'cognito',
    origin: origin.origin,
    secret,
    issuer,
    clientId: env.COGNITO_CLIENT_ID,
    inviteSignup:
      env.INVITE_SIGNUP === 'true' &&
      issuer.startsWith('https://cognito-idp.eu-north-1.amazonaws.com/'),
    cognitoDomain,
    pushPublicKey,
  };
}
