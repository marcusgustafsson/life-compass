import { readFileSync } from 'node:fs';
import { CfnRole } from 'aws-cdk-lib/aws-iam';
import { CfnFunction, CfnPermission } from 'aws-cdk-lib/aws-lambda';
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

export function createBetaIdentity(app: App, invitations = false) {
  const stack = new Stack(app, 'Samtid-beta-Identity', {
    env: { region },
    terminationProtection: true,
    synthesizer: new BootstraplessSynthesizer(),
  });
  Tags.of(stack).add('Environment', 'beta');
  const guard = invitations ? invitationGuard(stack) : undefined;
  const pool = new CfnUserPool(stack, 'Members', {
    userPoolTier: 'ESSENTIALS',
    adminCreateUserConfig: { allowAdminCreateUserOnly: !guard },
    ...(guard && { lambdaConfig: { preSignUp: guard.attrArn } }),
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
    mfaConfiguration: 'OFF',
    policies: {
      signInPolicy: { allowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'] },
      passwordPolicy: { minimumLength: 14, temporaryPasswordValidityDays: 3 },
    },
  });
  if (guard)
    new CfnPermission(stack, 'InvokeInvitationGuard', {
      action: 'lambda:InvokeFunction',
      functionName: guard.attrArn,
      principal: 'cognito-idp.amazonaws.com',
      sourceArn: pool.attrArn,
      sourceAccount: stack.account,
    });
  pool.applyRemovalPolicy(RemovalPolicy.RETAIN);
  const client = new CfnUserPoolClient(stack, 'Web', {
    userPoolId: pool.ref,
    generateSecret: false,
    explicitAuthFlows: ['ALLOW_USER_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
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

function invitationGuard(stack: Stack) {
  const name = 'SamtidInvitationGuard';
  const role = new CfnRole(stack, 'InvitationGuardRole', {
    roleName: name,
    assumeRolePolicyDocument: {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { Service: 'lambda.amazonaws.com' },
          Action: 'sts:AssumeRole',
        },
      ],
    },
  });
  return new CfnFunction(stack, 'InvitationGuard', {
    functionName: name,
    runtime: 'nodejs22.x',
    handler: 'index.handler',
    role: role.attrArn,
    timeout: 4,
    memorySize: 128,
    code: {
      zipFile: readFileSync(
        new URL('./invitation-guard.cjs', import.meta.url),
        'utf8',
      ),
    },
  });
}
