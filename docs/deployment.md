# Deployment and operating-cost decision

Status: local S3/CloudFront CDK definitions and offline verification exist; backend topology remains proposed. No infrastructure, trust roles or deployment workflows are provisioned. User selected the personal GitHub repository `marcusgustafsson/life-compass` (public visibility accepted) and the user's own AWS account in Stockholm (`eu-north-1`). AWS account ID and budget are still needed before deployment preparation is finalized.

## GitHub → AWS delivery

1. Pull requests run checks without AWS credentials. Protect main with required checks after the first successful workflow run.
2. A trusted main build produces versioned web/API artifacts identified by commit SHA. Pin third-party Actions to reviewed commit SHAs.
3. GitHub Actions obtains a short-lived AWS session using OIDC. Trust must match the exact repository subject and `aud=sts.amazonaws.com`; no owner-wide wildcard.
4. Use distinct development and production roles/stacks/data/secrets. A deploy role must not edit its own trust or grant itself additional privileges. Scope CDK bootstrap roles, CloudFormation execution permissions and pass-role permissions deliberately.
5. Deploy development only after its concrete infrastructure/cost approval. Promote the same tested artifact to production after explicit approval and critical E2E checks.
6. Production environment permits only the release branch. Use required reviewers when supported. A workflow_dispatch button alone is not equivalent to an enforced separate approval.

Check the actual repository OIDC subject before creating trust: new repositories may include immutable owner/repository IDs. Do not copy a legacy `repo:owner/name:...` example blindly. Environment subjects must match the environment and use branch restrictions; environment naming alone does not restrict branches. See [GitHub's AWS OIDC guide](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws).

The repository is currently public, allowing a simpler GitHub environment approval path. If it becomes private, recheck plan support: private environment/reviewer controls depend on the subscription. If reviewers are unavailable, keep production execution out of the automatic role; GitHub can propose an immutable CloudFormation change set and an authorized human executes it in AWS. Never silently remove the approval gate. See [GitHub environment controls](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).

## Two-person Stockholm pilot

The working target is below 100 SEK/month including assumed tax. No spending has been approved. The lowest-cost candidate that passed the local headroom and latency checks is one 1 GB Linux Lightsail instance hosting static assets, the Fastify API and local PostgreSQL. Build off-host and develop locally. This trades high availability for low fixed cost. The owner must manage OS and database updates, TLS, backups and recovery. Revisit managed hosting if downtime is unacceptable or maintenance outweighs the savings.

Run `pnpm pilot:budget` or `pnpm pilot:budget 11` to change the exchange rate. Planning inputs reviewed 2026-12-22 for [Stockholm](https://docs.aws.amazon.com/general/latest/gr/lightsail.html):

| Always-on [Lightsail](https://aws.amazon.com/lightsail/pricing/) including public IPv4 | Average billable [snapshot storage](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-faq-snapshots.html) | Monthly USD before tax including DB backups | SEK at 10 per USD and assumed 25% VAT |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------: | ------------------------------------------: | ------------------------------------: |
| 512 MB, $5                                                                             |                                                                                                                            0 GB |                                     5.03465 |                                 62.93 |
| 1 GB, $7                                                                               |                                                                                                                            0 GB |                                     7.03465 |                                 87.93 |
| 1 GB, $7                                                                               |                                                                                                                           10 GB |                                     7.53465 |                                 94.18 |
| 1 GB, $7                                                                               |                                                                                                                           20 GB |                                     8.03465 |                                100.43 |
| 2 GB, $12                                                                              |                                                                                                                           10 GB |                                    12.53465 |                                156.68 |

Every row includes 30 daily logical backups averaging 0.05 GB each, 1.5 GB steady state and 30 single PUTs. [S3 Standard in eu-north-1, regional price file](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/eu-north-1/index.csv) uses $0.023/GB-month and $0.005 per thousand PUTs. These are size assumptions. The drill uses a much smaller fixture. Server snapshots are optional and cost $0.05/GB-month across retained copies. Automatic snapshots retain the latest seven. A machine snapshot and a separately recoverable database dump serve different purposes.

With 10 GB of snapshots, the margin is about 5.82 SEK. Another $0.50/month or an exchange rate of 11 SEK/USD pushes the estimate above target. This assumes available [Cognito Lite/Essentials free allowance](https://aws.amazon.com/cognito/pricing/) for two direct sign-ins, existing DNS/domain, included traffic, no paid messaging, external logging, extra environments, paid support or promotional credits. Reprice all extras, actual tax, currency conversion and account-wide usage before approval. Alerts cannot cap a bill.

### Sizing decision

Use the [1 GB profile](../infrastructure/pilot/README.md#local-serving-profile) for a future approved test. Budget for independent database backups. Use the 87.93 SEK scenario only if an automated rebuild and restore including configuration and secrets meets the agreed downtime target. Until then allow for snapshots as well. The 10 GB example costs 94.18 SEK. No separately paid load balancer, NAT gateway, managed database or always-on staging VM is included.

The 512 MB profile saved 25 SEK at identical backup settings but missed the local memory margin during the [comparison](adr/0033-household-pilot.md). [Lightsail CPU baselines](https://docs.aws.amazon.com/lightsail/latest/userguide/baseline-cpu-performance.html) are 5% for 512 MB and 10% for 1 GB. Check real burst capacity, memory and API latency during an approved trial. Investigate sustained slow requests, memory pressure or depleted credits before paying for the next tier.

### Operating conditions before a hosted trial

- Confirm the account, regional bundle availability, price, budget alerts and named maintenance owner. Test the [local drill](../infrastructure/pilot/README.md) on a disposable hosted installation after approval, including OS overhead, TLS, sustained load, updates and restore time. Scale up only after reviewing cost.
- Expose HTTPS via a same-origin reverse proxy. Restrict administrative access and bind PostgreSQL and Fastify to loopback. Require Cognito, verified users, secure cookies and separate database roles. Close public registration to uninvited users for the pilot. Review IAM, OIDC, credential rotation and firewall rules before deployment.
- Plan daily encrypted database backups to private S3 in Stockholm with 30-day retention. Separate upload permission from restore and deletion privileges. Alert on failed or stale backups and rehearse a new host restore with independent credentials, roles, secrets, TLS and an immutable release. Daily success implies up to roughly 24 hours of data loss. Confirm this is acceptable. A single VM is a single point of failure.
- The current CDK stacks cover only the static frontend. The local exercise uses fictional data and no cloud services. Hosted backup automation, secured worker configuration, access restrictions, monitoring, recovery timing and the VM delivery path remain open.

## Managed topology alternatives

| Option                                      | Benefits                                                            | Costs and compromises                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| ECS Fargate + ALB + private RDS             | Straightforward long-running Fastify process; preferred-stack match | Always-on compute, ALB and egress floor; NAT or endpoints add cost                                                   |
| API Gateway HTTP API + Lambda + private RDS | Lower API idle cost; same use cases behind a Lambda adapter         | Database remains always-on; cold starts, concurrency/connection limits and VPC egress need testing                   |
| Lambda + Aurora Serverless                  | Potential elastic capacity                                          | Availability, scaling floor, resume latency and pricing need regional verification; not assumed cheaper              |
| Single VM + PostgreSQL                      | Lower apparent service bill                                         | Transfers patching, backup, failover and recovery work to the owner; not recommended for first production deployment |

For a managed deployment, evaluate Lambda + RDS first. Retain Fargate as the long-running alternative if adapter, connection or egress overhead erases savings. Keep the portable Fastify boundaries.

Both candidates use S3/CloudFront for static assets, Cognito, private S3 storage when files are introduced, Secrets Manager and CloudWatch. CloudFront certificates require its supported certificate region even while application data stays in Stockholm; verify certificate/CDK cross-region setup at implementation.

## Illustrative monthly budget, not a regional quote

Planning assumptions: 730 hours, two active adults, 100,000 API requests/month, 512MB Lambda at 200ms average, or one 0.25 vCPU/0.5GB Fargate task; small Single-AZ PostgreSQL and 20GB storage. USD excluding tax, credits, free tiers, support and domain registration. The following rates are explicitly budgeting assumptions, not verified Stockholm SKU prices. Reprice with the AWS calculator for `eu-north-1` before approval.

| Item                                                          | Assumed rate/input                              | Monthly allowance |
| ------------------------------------------------------------- | ----------------------------------------------- | ----------------- |
| Fargate                                                       | 730 × (0.25 × $0.05/vCPU-h + 0.5 × $0.006/GB-h) | $11.32            |
| ALB base + low capacity usage                                 | 730 × $0.03/h + $1–5                            | $22.90–26.90      |
| NAT gateway (if used)                                         | 730 × $0.05/h + processing                      | $36.50 + usage    |
| Private RDS compute                                           | 730 × $0.025–0.045/h                            | $18.25–32.85      |
| DB storage                                                    | 20GB × $0.12–0.15                               | $2.40–3.00        |
| Lambda compute and requests                                   | 10,000 GB-s × $0.00002 + 0.1 × $0.20            | $0.22             |
| HTTP API                                                      | 0.1 million × assumed $1.20/million             | $0.12             |
| Static hosting, logs, secrets, DNS, registry, backups and IPs | Small-use contingency; verify individually      | $10–25            |

Fargate + ALB + RDS + one NAT: approximately **$102–136/month**, plus metered network usage. Lambda + RDS before paid egress/endpoints: approximately **$31–62/month**. Adding one NAT takes the latter to roughly **$68–99/month**. Endpoints also have charges and are not assumed free replacements. RDS Proxy, extra backup retention, Multi-AZ and additional environments increase these figures. An identically always-on dev environment roughly doubles the common fixed services; local development is the default until cloud testing is needed.

Lambda still needs a concrete route for secrets, provider calls, and other outbound access. A NAT-free design needs a complete destination inventory and tested endpoint/egress choices. Cap Lambda concurrency and DB pools; benchmark before deciding whether a proxy is necessary. A single task and Single-AZ database are budget configurations, not high-availability claims.

Pricing sources reviewed 2026-12-20: [Fargate](https://aws.amazon.com/fargate/pricing/), [RDS PostgreSQL](https://aws.amazon.com/rds/postgresql/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/), [VPC/NAT](https://aws.amazon.com/vpc/pricing/), [ALB](https://aws.amazon.com/elasticloadbalancing/pricing/), [API Gateway](https://aws.amazon.com/api-gateway/pricing/). These confirm billing dimensions; the retrieved pages did not establish exact Stockholm prices. Regional calculator export remains a provisioning prerequisite.

## Before provisioning

- Confirm account identity, region, budget and cost alarms.
- Prepare CDK diff, exact regional estimate, IAM trust/permissions and network diagram for review.
- Configure the approved GitHub/AWS OIDC bootstrap; retain no long-lived deployment keys.
- Validate private DB/storage, encryption, environment separation and role boundaries with CDK assertions.
- Define retention, restore procedure, rollback and export/deletion; verify a restore.
- Record user approval for the specific paid development resources, and separately for production deployment.

## Release and recovery

Use additive/backward-compatible migrations before deploying consumers; defer destructive cleanup to a reviewed later release. Migrations run once with a dedicated role, not each API startup. Take/verify appropriate backups before risky changes. A code rollback must remain compatible with the new schema; never assume a down migration is data-safe.

Use immutable API image/artifact versions and versioned frontend assets. Roll back by redeploying a known tested release; verify health and critical flows afterward. Keep sensitive content out of logs and set explicit retention. Test restoration into an isolated environment with fictional data before real household use.

Local verification commands: `pnpm test:infra` and `pnpm infra:synth`. See [ADR 0005](adr/0005-local-infrastructure-and-migration-verification.md) for scope and limits.
