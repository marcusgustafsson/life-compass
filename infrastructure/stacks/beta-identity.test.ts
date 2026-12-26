import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { expect, it } from 'vitest';
import { createBetaIdentity } from './beta-identity';

it('isolates the beta in Stockholm and keeps identities across replacements', () => {
  const stack = createBetaIdentity(new App());
  expect(stack.region).toBe('eu-north-1');
  expect(stack.terminationProtection).toBe(true);
  const t = Template.fromStack(stack);
  t.resourceCountIs('AWS::Cognito::UserPool', 1);
  t.hasResource('AWS::Cognito::UserPool', {
    DeletionPolicy: 'Retain',
    UpdateReplacePolicy: 'Retain',
    Properties: {
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: true },
      UsernameAttributes: ['email'],
      AutoVerifiedAttributes: ['email'],
      MfaConfiguration: 'OFF',
      Policies: {
        SignInPolicy: { AllowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'] },
      },
      DeletionProtection: 'ACTIVE',
      UserPoolTier: 'ESSENTIALS',
    },
  });
  t.resourceCountIs('AWS::Cognito::UserPoolUser', 0);
  t.resourceCountIs('AWS::Route53::RecordSet', 0);
});

it('limits the only public client to the code flow and exact apex HTTPS returns', () => {
  const t = Template.fromStack(createBetaIdentity(new App()));
  const clients = Object.values(
    t.findResources('AWS::Cognito::UserPoolClient'),
  );
  expect(clients).toHaveLength(1);
  expect(clients[0]?.Properties).toMatchObject({
    ExplicitAuthFlows: ['ALLOW_USER_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
    AllowedOAuthFlowsUserPoolClient: true,
    AllowedOAuthFlows: ['code'],
    AllowedOAuthScopes: ['openid', 'email', 'profile'],
    SupportedIdentityProviders: ['COGNITO'],
    GenerateSecret: false,
    PreventUserExistenceErrors: 'ENABLED',
    CallbackURLs: ['https://samtid.app/auth/callback'],
    LogoutURLs: ['https://samtid.app/account'],
  });
  t.hasResourceProperties('AWS::Cognito::UserPoolDomain', {
    ManagedLoginVersion: 2,
  });
  t.hasResourceProperties('AWS::Cognito::ManagedLoginBranding', {
    UseCognitoProvidedValues: true,
  });
  t.hasOutput('PublicOrigin', { Value: 'https://samtid.app' });
});

it('only enables signup alongside an invitation guard scoped to this user pool', () => {
  const t = Template.fromStack(createBetaIdentity(new App(), true));
  t.hasResourceProperties('AWS::Cognito::UserPool', {
    AdminCreateUserConfig: { AllowAdminCreateUserOnly: false },
    LambdaConfig: { PreSignUp: { 'Fn::GetAtt': ['InvitationGuard', 'Arn'] } },
  });
  t.hasResourceProperties('AWS::Lambda::Permission', {
    Principal: 'cognito-idp.amazonaws.com',
    Action: 'lambda:InvokeFunction',
    SourceArn: { 'Fn::GetAtt': ['Members', 'Arn'] },
    SourceAccount: { Ref: 'AWS::AccountId' },
  });
  t.resourceCountIs('AWS::IAM::Policy', 0);
});

it('rejects direct signups, failed invitation checks and redirects, and never auto-verifies email', async () => {
  const { createRequire } = await import('node:module');
  const { createHash } = await import('node:crypto');
  const { vi } = await import('vitest');
  const { handler } = createRequire(import.meta.url)('./invitation-guard.cjs');
  const token = 'B'.repeat(43);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const request = {
    userAttributes: { email: 'Guest@example.test' },
    validationData: { invitation: token },
  };
  const event = { triggerSource: 'PreSignUp_SignUp', request, response: {} };
  const send = vi
    .fn()
    .mockResolvedValueOnce({ status: 404 })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 204 });
  vi.stubGlobal('fetch', send);
  try {
    await expect(
      handler({ ...event, request: { ...request, validationData: null } }),
    ).rejects.toThrow();
    await expect(
      handler({ ...event, triggerSource: 'PreSignUp_ExternalProvider' }),
    ).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
    await expect(handler(event)).rejects.toThrow();
    await expect(handler(event)).rejects.toThrow();
    expect(await handler(event)).toEqual({ ...event, response: {} });
    expect(send).toHaveBeenCalledWith(
      'https://samtid.app/api/invitation-check',
      expect.objectContaining({
        redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + hash(hash(token) + ':guest@example.test'),
        },
      }),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
