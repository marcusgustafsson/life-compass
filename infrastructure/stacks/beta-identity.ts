import {
  App,
  BootstraplessSynthesizer,
  CfnOutput,
  Fn,
  RemovalPolicy,
  Stack,
  Tags,
} from 'aws-cdk-lib';
import {
  CfnManagedLoginBranding,
  CfnUserPool,
  CfnUserPoolClient,
  CfnUserPoolDomain,
} from 'aws-cdk-lib/aws-cognito';

const origin = 'https://samtid.app';
const region = 'eu-north-1';

export function createBetaIdentity(app: App) {
  const stack = new Stack(app, 'Samtid-beta-Identity', {
    env: { region },
    terminationProtection: true,
    synthesizer: new BootstraplessSynthesizer(),
  });
  Tags.of(stack).add('Environment', 'beta');
  const pool = new CfnUserPool(stack, 'Members', {
    userPoolTier: 'ESSENTIALS',
    adminCreateUserConfig: { allowAdminCreateUserOnly: true },
    deletionProtection: 'ACTIVE',
    usernameAttributes: ['email'],
    usernameConfiguration: { caseSensitive: false },
    autoVerifiedAttributes: ['email'],
    userAttributeUpdateSettings: {
      attributesRequireVerificationBeforeUpdate: ['email'],
    },
    accountRecoverySetting: {
      recoveryMechanisms: [{ name: 'verified_email', priority: 1 }],
    },
    mfaConfiguration: 'ON',
    enabledMfas: ['SOFTWARE_TOKEN_MFA'],
    policies: {
      passwordPolicy: { minimumLength: 14, temporaryPasswordValidityDays: 3 },
    },
  });
  pool.applyRemovalPolicy(RemovalPolicy.RETAIN);
  const client = new CfnUserPoolClient(stack, 'Web', {
    userPoolId: pool.ref,
    generateSecret: false,
    allowedOAuthFlowsUserPoolClient: true,
    allowedOAuthFlows: ['code'],
    allowedOAuthScopes: ['openid', 'email', 'profile'],
    supportedIdentityProviders: ['COGNITO'],
    preventUserExistenceErrors: 'ENABLED',
    enableTokenRevocation: true,
    callbackUrLs: [origin + '/auth/callback'],
    logoutUrLs: [origin + '/account'],
  });
  // Use the stack UUID to avoid embedding an account identifier in the URL.
  const prefix = 'samtid-beta-' + Fn.select(2, Fn.split('/', stack.stackId));
  const domain = new CfnUserPoolDomain(stack, 'Login', {
    userPoolId: pool.ref,
    domain: prefix,
    managedLoginVersion: 2,
  });
  const branding = new CfnManagedLoginBranding(stack, 'LoginStyle', {
    userPoolId: pool.ref,
    clientId: client.ref,
    useCognitoProvidedValues: true,
  });
  branding.addResourceDependency(domain);
  new CfnOutput(stack, 'PublicOrigin', { value: origin });
  new CfnOutput(stack, 'CognitoIssuer', {
    value: 'https://cognito-idp.' + region + '.amazonaws.com/' + pool.ref,
  });
  new CfnOutput(stack, 'CognitoDomain', {
    value: 'https://' + prefix + '.auth.' + region + '.amazoncognito.com',
  });
  new CfnOutput(stack, 'CognitoClientId', { value: client.ref });
  return stack;
}
