import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { expect, it } from 'vitest';
import { createHost } from './host';

it('keeps the only server in Stockholm with SSH restricted to an operator and only HTTPS/HTTP public', () => {
  const stack = createHost(new App());
  expect(stack.region).toBe('eu-north-1');
  expect(stack.terminationProtection).toBe(true);
  const t = Template.fromStack(stack);
  t.resourceCountIs('AWS::Lightsail::Instance', 1);
  const vm = Object.values(t.findResources('AWS::Lightsail::Instance'))[0]!;
  expect(vm.DeletionPolicy).toBe('Retain');
  expect(vm.Properties.Networking.Ports).toEqual([
    { FromPort: 80, ToPort: 80, Protocol: 'tcp', Cidrs: ['0.0.0.0/0'] },
    { FromPort: 443, ToPort: 443, Protocol: 'tcp', Cidrs: ['0.0.0.0/0'] },
    {
      FromPort: 22,
      ToPort: 22,
      Protocol: 'tcp',
      Cidrs: [{ Ref: 'OperatorCidr' }],
    },
  ]);
  const pattern = new RegExp(t.toJSON().Parameters.OperatorCidr.AllowedPattern);
  expect(pattern.test('192.0.2.1/32')).toBe(true);
  expect(pattern.test('0.0.0.0/0')).toBe(false);
  t.resourceCountIs('AWS::Lightsail::StaticIp', 1);
  t.resourceCountIs('AWS::Route53::RecordSet', 0);
});

it('installs AWS CLI separately from the Ubuntu 24.04 Docker packages', () => {
  const t = Template.fromStack(createHost(new App()));
  const script = t.toJSON().Resources.Host.Properties.UserData;
  expect(script).not.toMatch(/apt-get install .*\bawscli\b/);
  expect(script).toContain('docker.io docker-compose-v2');
  expect(script).not.toContain('snap install aws-cli');
  expect(script).toContain('FB5DB77FD5C118B80511ADA8A6310ACC4672475C');
  expect(script).toMatch(
    /gpg --batch --verify aws.zip.sig aws.zip[\s\S]+aws\/install/,
  );
  expect(script).toContain('/usr/local/bin/aws --version');
});

it('retains the encrypted recovery store, limits backup writes and never issues static keys', () => {
  const t = Template.fromStack(createHost(new App()));
  t.hasResource('AWS::S3::Bucket', {
    DeletionPolicy: 'Retain',
    UpdateReplacePolicy: 'Retain',
    Properties: {
      VersioningConfiguration: { Status: 'Enabled' },
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: {
        ServerSideEncryptionConfiguration: [
          { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
        ],
      },
    },
  });
  t.resourceCountIs('AWS::IAM::AccessKey', 0);
  const grants = JSON.stringify(t.findResources('AWS::IAM::Role'));
  expect(grants).toContain('s3:PutObject');
  expect(grants).not.toMatch(/s3:(Delete|GetObject|ListBucket|\*)/);
  expect(grants).toContain('backups/');
});

it('accepts a pinned GitHub environment only and permits publishing without backup access', async () => {
  const { createPublisher } = await import('./publisher');
  const t = Template.fromStack(createPublisher(new App()));
  const regex = new RegExp(t.toJSON().Parameters.RepoSubject.AllowedPattern);
  for (const id of [
    'repo:marcusgustafsson/life-compass:environment:beta',
    'repo:marcusgustafsson@123/life-compass@789:environment:beta',
  ])
    expect(regex.test(id)).toBe(true);
  for (const id of [
    'repo:marcusgustafsson/life-compass:pull_request',
    'repo:marcusgustafsson/life-compass:environment:prod',
    'repo:another/life-compass:environment:beta',
    'repo:*',
  ])
    expect(regex.test(id)).toBe(false);
  const role = Object.values(t.findResources('AWS::IAM::Role'))[0]!.Properties;
  expect(
    role.AssumeRolePolicyDocument.Statement[0].Condition.StringEquals,
  ).toMatchObject({
    'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
    'token.actions.githubusercontent.com:sub': { Ref: 'RepoSubject' },
  });
  const allowed = role.Policies[0].PolicyDocument.Statement;
  expect(allowed).toHaveLength(1);
  expect(allowed[0].Action).toEqual('s3:PutObject');
  expect(JSON.stringify(allowed[0].Resource)).toContain('/releases/');
});
it('host and identity can be submitted without granting CDK bootstrap permissions', async () => {
  const { createBetaIdentity } = await import('./beta-identity');
  for (const build of [createHost, createBetaIdentity])
    expect(
      Template.fromStack(build(new App())).toJSON().Parameters
        ?.BootstrapVersion,
    ).toBeUndefined();
});
