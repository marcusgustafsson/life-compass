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
      MfaConfiguration: 'ON',
      EnabledMfas: ['SOFTWARE_TOKEN_MFA'],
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
