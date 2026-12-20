# ADR 0005: Local infrastructure and migration verification

Date: 2026-12-20. Status: implemented locally; no deployment authorized.

## Context and decision

The existing web application needs a concrete infrastructure test target, while backend topology and cloud account approval are still open. Define only S3/CloudFront static hosting for separate dev/prod stacks in eu-north-1. Retain/version encrypted private buckets, require TLS, and scope CloudFront read access to each distribution. Production stack termination protection is enabled. No shared fixed bucket names, deployment role, networking or compute resources are introduced.

The CDK harness synthesizes without credentials or lookups and is checked in CI. It does not publish assets or create AWS resources. Default CloudFront cache is disabled initially to avoid stale entrypoints; cache optimization, custom domain, API routing, SPA deep-link routing, security headers refinement and live integration checks belong to deployment/application-shell slices.

## Alternatives and tradeoffs

An empty CDK stack would prove only the tool runs. A complete backend deployment would prematurely select a topology and incur unnecessary complexity. Static hosting is already part of the accepted architecture and consumes the built frontend. It is not a standalone complete app deployment: the readiness screen also requires the API, which this stack does not yet route.

AWS CDK 2.279.0 has incompatible Bucket/IBucket optional-property declarations under exactOptionalPropertyTypes. Infrastructure has a separate strict TypeScript configuration with only that flag disabled. Application code retains exactOptionalPropertyTypes. Avoid unsafe casts in resource definitions; reassess this boundary on library upgrades.

## Database safety

The migration runner accepts an explicit migration directory for tooling and tests, defaulting to committed application migrations. A dedicated PostgreSQL connection obtains a database-local advisory lock before checking journal history and migrating. After obtaining the lock, the runner takes a temporary local snapshot of the migration directory. It validates strictly increasing safe integer timestamps and requires recorded history to match the snapshot prefix, then runs Drizzle against that same snapshot. The temporary directory is removed in all outcomes. Changed or missing applied history fails before pending SQL runs. The runner closes the connection in all outcomes, releasing its lock. Lock acquisition/DDL lock wait is bounded to ten seconds; connection acquisition to five seconds.

Drizzle remains the SQL migration executor and transaction owner. Test-only schema fixtures prove preservation of existing rows, numeric precision, timestamps, constraints and grants; failed upgrade rollback; corrected retry; replay; and concurrent runners. No fixture table enters the application migration directory.

## Security and operations

The migration owner remains separate from the restricted API role. A history mismatch requires investigation, not rewriting the journal or disabling checks. This protects operational consistency; it is not an independent authorization boundary against a database owner. Backups and live recovery drills still require separate release work.

The existing PR is extended because foundation 1.1 is not yet merged. CI adds offline synthesis and resource assertions without AWS credentials. Actual provisioning still requires a reviewed cost estimate, account identity and explicit approval.
