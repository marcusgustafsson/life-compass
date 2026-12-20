import { App } from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { expect, it } from 'vitest';
import { createFrontendStack } from './frontend';
it.each(['dev', 'prod'])('protects frontend assets in %s', (stage) => {
  const stack = createFrontendStack(new App(), stage);
  const t = Template.fromStack(stack);
  const distribution = Object.keys(
    t.findResources('AWS::CloudFront::Distribution'),
  )[0]!;
  expect(stack.terminationProtection).toBe(stage === 'prod');
  t.hasResource('AWS::S3::Bucket', {
    DeletionPolicy: 'Retain',
    UpdateReplacePolicy: 'Retain',
    Properties: {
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
      VersioningConfiguration: { Status: 'Enabled' },
      OwnershipControls: {
        Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }],
      },
    },
  });
  t.hasResourceProperties('AWS::S3::BucketPolicy', {
    PolicyDocument: {
      Statement: Match.arrayEquals([
        Match.objectLike({
          Effect: 'Deny',
          Principal: { AWS: '*' },
          Action: 's3:*',
          Condition: { Bool: { 'aws:SecureTransport': 'false' } },
        }),
        Match.objectLike({
          Effect: 'Allow',
          Principal: { Service: 'cloudfront.amazonaws.com' },
          Action: 's3:GetObject',
          Condition: {
            StringEquals: {
              'AWS:SourceArn': {
                'Fn::Join': [
                  '',
                  [
                    'arn:',
                    { Ref: 'AWS::Partition' },
                    ':cloudfront::',
                    { Ref: 'AWS::AccountId' },
                    ':distribution/',
                    { Ref: distribution },
                  ],
                ],
              },
            },
          },
        }),
      ]),
    },
  });
  t.hasResourceProperties('AWS::CloudFront::OriginAccessControl', {
    OriginAccessControlConfig: {
      OriginAccessControlOriginType: 's3',
      SigningBehavior: 'always',
      SigningProtocol: 'sigv4',
    },
  });
  t.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: {
      DefaultRootObject: 'index.html',
      DefaultCacheBehavior: Match.objectLike({
        ViewerProtocolPolicy: 'redirect-to-https',
        AllowedMethods: ['GET', 'HEAD', 'OPTIONS'],
      }),
      Origins: Match.arrayWith([
        Match.objectLike({ OriginAccessControlId: Match.anyValue() }),
      ]),
    },
  });
  expect(stack.region).toBe('eu-north-1');
});
it('isolates stages without fixed physical names or cross-stack references', () => {
  const app = new App();
  const dev = createFrontendStack(app, 'dev');
  const prod = createFrontendStack(app, 'prod');
  expect(dev.stackName).not.toBe(prod.stackName);
  for (const stack of [dev, prod]) {
    const t = Template.fromStack(stack);
    t.resourceCountIs('AWS::S3::Bucket', 1);
    t.hasResourceProperties('AWS::S3::Bucket', { BucketName: Match.absent() });
    expect(JSON.stringify(t.toJSON())).not.toContain('Fn::ImportValue');
  }
});
it('rejects unknown environments rather than creating accidental stacks', () => {
  expect(() => createFrontendStack(new App(), 'production-typo')).toThrow(
    'stage',
  );
});
