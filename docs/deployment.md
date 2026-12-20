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

## Topology alternatives

| Option                                      | Benefits                                                            | Costs and compromises                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| ECS Fargate + ALB + private RDS             | Straightforward long-running Fastify process; preferred-stack match | Always-on compute, ALB and egress floor; NAT or endpoints add cost                                                   |
| API Gateway HTTP API + Lambda + private RDS | Lower API idle cost; same use cases behind a Lambda adapter         | Database remains always-on; cold starts, concurrency/connection limits and VPC egress need testing                   |
| Lambda + Aurora Serverless                  | Potential elastic capacity                                          | Availability, scaling floor, resume latency and pricing need regional verification; not assumed cheaper              |
| Single VM + PostgreSQL                      | Lower apparent service bill                                         | Transfers patching, backup, failover and recovery work to the owner; not recommended for first production deployment |

**Recommendation:** retain portable Fastify boundaries and provision nothing during local development. Evaluate Lambda + RDS first for a small household beta; retain Fargate as the simpler long-running alternative if adapter/connection/egress overhead erases savings. Hosting is proposed, not accepted as a measured result.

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
