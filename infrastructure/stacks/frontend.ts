import { App, Stack, RemovalPolicy, Tags, CfnOutput } from 'aws-cdk-lib';
import {
  Bucket,
  BlockPublicAccess,
  BucketEncryption,
  ObjectOwnership,
} from 'aws-cdk-lib/aws-s3';
import {
  Distribution,
  ViewerProtocolPolicy,
  AllowedMethods,
  CachePolicy,
  ResponseHeadersPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
export function createFrontendStack(app: App, stage: string): Stack {
  if (stage !== 'dev' && stage !== 'prod')
    throw new Error('Unsupported deployment stage');
  const stack = new Stack(app, `Kompass-${stage}-Frontend`, {
    env: { region: 'eu-north-1' },
    terminationProtection: stage === 'prod',
  });
  Tags.of(stack).add('Application', 'Kompass');
  Tags.of(stack).add('Environment', stage);
  const assets = new Bucket(stack, 'Assets', {
    blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
    encryption: BucketEncryption.S3_MANAGED,
    versioned: true,
    enforceSSL: true,
    objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
    removalPolicy: RemovalPolicy.RETAIN,
  });
  const distribution = new Distribution(stack, 'Distribution', {
    defaultRootObject: 'index.html',
    defaultBehavior: {
      origin: S3BucketOrigin.withOriginAccessControl(assets),
      viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      allowedMethods: AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
      cachePolicy: CachePolicy.CACHING_DISABLED,
      responseHeadersPolicy: ResponseHeadersPolicy.SECURITY_HEADERS,
      compress: true,
    },
  });
  new CfnOutput(stack, 'AssetBucket', { value: assets.bucketName });
  new CfnOutput(stack, 'DistributionDomain', {
    value: distribution.distributionDomainName,
  });
  return stack;
}
