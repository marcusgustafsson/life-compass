import {
  App,
  BootstraplessSynthesizer,
  CfnOutput,
  CfnParameter,
  Duration,
  RemovalPolicy,
  Stack,
  Tags,
} from 'aws-cdk-lib';
import { CfnInstance, CfnStaticIp } from 'aws-cdk-lib/aws-lightsail';
import {
  BlockPublicAccess,
  Bucket,
  BucketEncryption,
  ObjectOwnership,
} from 'aws-cdk-lib/aws-s3';
import {
  PolicyDocument,
  PolicyStatement,
  Role,
  ServicePrincipal,
} from 'aws-cdk-lib/aws-iam';

export function createHost(app: App) {
  const stack = new Stack(app, 'Samtid-Host', {
    env: { region: 'eu-north-1' },
    terminationProtection: true,
    synthesizer: new BootstraplessSynthesizer(),
  });
  Tags.of(stack).add('Application', 'Samtid');
  const input = (id: string, description: string, allowedPattern: string) =>
    new CfnParameter(stack, id, { type: 'String', description, allowedPattern })
      .valueAsString;
  const operator = input(
    'OperatorCidr',
    'One current operator IPv4 address with /32 suffix',
    String.raw`^([0-9]{1,3}\.){3}[0-9]{1,3}/32$`,
  );
  const host = new CfnInstance(stack, 'Host', {
    instanceName: 'samtid',
    blueprintId: input(
      'UbuntuImage',
      'Verified regional Ubuntu 24.04 LTS blueprint',
      'ubuntu_24_04(_lts)?(_[0-9]+)?',
    ),
    bundleId: input(
      'LinuxBundle',
      'Verified Stockholm 1 GB Linux bundle with public IPv4',
      '[a-zA-Z0-9_]+',
    ),
    networking: {
      ports: [80, 443, 22].map((port) => ({
        fromPort: port,
        toPort: port,
        protocol: 'tcp',
        cidrs: [port === 22 ? operator : '0.0.0.0/0'],
      })),
    },
    userData:
      '#!/bin/bash\nset -eu\nexport DEBIAN_FRONTEND=noninteractive\napt-get update\napt-get install -y docker.io docker-compose-v2 awscli unattended-upgrades\nsystemctl enable --now docker\n',
  });
  host.applyRemovalPolicy(RemovalPolicy.RETAIN);
  const ip = new CfnStaticIp(stack, 'Address', {
    staticIpName: 'samtid-web',
    attachedTo: host.instanceName,
  });
  ip.addResourceDependency(host);
  const bucket = new Bucket(stack, 'Recovery', {
    blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
    encryption: BucketEncryption.S3_MANAGED,
    enforceSSL: true,
    objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
    versioned: true,
    removalPolicy: RemovalPolicy.RETAIN,
    lifecycleRules: [
      {
        prefix: 'backups/',
        expiration: Duration.days(35),
        noncurrentVersionExpiration: Duration.days(7),
        abortIncompleteMultipartUploadAfter: Duration.days(1),
      },
    ],
  });
  // Dedicated hybrid node. No parameter-store reads or remote-command channel.
  const writer = new Role(stack, 'SnapshotWriter', {
    assumedBy: new ServicePrincipal('ssm.amazonaws.com', {
      conditions: { StringEquals: { 'aws:SourceAccount': stack.account } },
    }),
    inlinePolicies: {
      Upload: new PolicyDocument({
        statements: [
          new PolicyStatement({
            actions: ['ssm:UpdateInstanceInformation'],
            resources: ['*'],
          }),
          new PolicyStatement({
            actions: ['s3:PutObject'],
            resources: [bucket.arnForObjects('backups/*')],
          }),
        ],
      }),
    },
  });
  new CfnOutput(stack, 'AddressIPv4', { value: ip.attrIpAddress });
  new CfnOutput(stack, 'BackupBucket', { value: bucket.bucketName });
  new CfnOutput(stack, 'BackupRole', { value: writer.roleName });
  return stack;
}
