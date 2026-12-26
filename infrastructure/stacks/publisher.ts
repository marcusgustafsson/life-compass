import {
  App,
  BootstraplessSynthesizer,
  CfnOutput,
  CfnParameter,
  Duration,
  RemovalPolicy,
  Stack,
} from 'aws-cdk-lib';
import {
  BlockPublicAccess,
  Bucket,
  BucketEncryption,
  ObjectOwnership,
} from 'aws-cdk-lib/aws-s3';
import {
  FederatedPrincipal,
  PolicyDocument,
  PolicyStatement,
  Role,
} from 'aws-cdk-lib/aws-iam';

// The account owner supplies an existing, verified GitHub provider and exact subject.
export function createPublisher(app: App) {
  const stack = new Stack(app, 'Samtid-Publisher', {
    env: { region: 'eu-north-1' },
    terminationProtection: true,
    synthesizer: new BootstraplessSynthesizer(),
  });
  const subject = new CfnParameter(stack, 'RepoSubject', {
    type: 'String',
    allowedPattern:
      '^repo:marcusgustafsson(/life-compass|@[0-9]+/life-compass@[0-9]+):environment:beta$',
    description:
      'Exact subject after restricting the beta environment to protected main.',
  });
  const source = 'token.actions.githubusercontent.com';
  const store = new Bucket(stack, 'Releases', {
    blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
    enforceSSL: true,
    encryption: BucketEncryption.S3_MANAGED,
    objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
    versioned: true,
    removalPolicy: RemovalPolicy.RETAIN,
    lifecycleRules: [
      {
        expiration: Duration.days(30),
        noncurrentVersionExpiration: Duration.days(7),
      },
    ],
  });
  const publisher = new Role(stack, 'Publisher', {
    assumedBy: new FederatedPrincipal(
      stack.formatArn({
        service: 'iam',
        region: '',
        resource: 'oidc-provider',
        resourceName: source,
      }),
      {
        StringEquals: {
          [source + ':sub']: subject.valueAsString,
          [source + ':aud']: 'sts.amazonaws.com',
        },
      },
      'sts:AssumeRoleWithWebIdentity',
    ),
    inlinePolicies: {
      Publish: new PolicyDocument({
        statements: [
          new PolicyStatement({
            actions: ['s3:PutObject'],
            resources: [store.arnForObjects('releases/*')],
            conditions: { StringEquals: { 's3:if-none-match': '*' } },
          }),
        ],
      }),
    },
  });
  new CfnOutput(stack, 'ReleaseBucket', { value: store.bucketName });
  new CfnOutput(stack, 'PublisherArn', { value: publisher.roleArn });
  return stack;
}
