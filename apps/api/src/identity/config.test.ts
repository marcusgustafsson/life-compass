import { it, expect } from 'vitest';
import { authConfig } from './config';
import { returnPath } from '@kompass/contracts/accounts';
it('rejects development or missing identity configuration outside local development', () => {
  for (const NODE_ENV of ['production', undefined]) {
    for (const AUTH_MODE of ['disabled', 'development', undefined])
      expect(() => authConfig({ NODE_ENV, AUTH_MODE })).toThrow();
  }
  expect(
    authConfig({ NODE_ENV: 'development', AUTH_MODE: 'development' }).mode,
  ).toBe('development');
});
it('requires an HTTPS origin, session secret and Cognito configuration in production', () => {
  const env = {
    NODE_ENV: 'production',
    AUTH_MODE: 'cognito',
    PUBLIC_ORIGIN: 'https://kompass.example.test',
    SESSION_SECRET: 'fictional-secret-at-least-32-characters',
    COGNITO_ISSUER:
      'https://cognito-idp.eu-north-1.amazonaws.com/eu-north-1_test',
    COGNITO_DOMAIN: 'https://example.auth.eu-north-1.amazoncognito.com',
    COGNITO_CLIENT_ID: 'test-client',
  };
  expect(authConfig(env).mode).toBe('cognito');
  for (const override of [
    { PUBLIC_ORIGIN: 'http://localhost:5173' },
    { PUBLIC_ORIGIN: 'https://example.test/other' },
    { SESSION_SECRET: '' },
    { COGNITO_ISSUER: 'https://elsewhere.test' },
    { COGNITO_DOMAIN: 'https://elsewhere.test' },
  ])
    expect(() => authConfig({ ...env, ...override })).toThrow();
});
it('accepts only bounded internal group and invitation return paths', () => {
  expect(returnPath.parse('/groups')).toBe('/groups');
  expect(returnPath.parse('/join/' + 'A'.repeat(43))).toContain('/join/');
  for (const path of [
    '//elsewhere.test',
    'https://elsewhere.test',
    '/\\elsewhere.test',
    '/groups?next=evil',
    '/groups/../../evil',
    '/join/%2f%2fevil',
    '/groups\n',
  ])
    expect(returnPath.safeParse(path).success).toBe(false);
});
it('preserves bounded personal/group overview paths across sign-in', () => {
  expect(returnPath.parse('/overview')).toBe('/overview');
  const path = '/overview/12345678-1234-4234-8234-123456789abc';
  expect(returnPath.parse(path)).toBe(path);
  expect(returnPath.safeParse('/overview//elsewhere.test').success).toBe(false);
});
