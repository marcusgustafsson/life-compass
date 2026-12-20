# CI and infrastructure verification plan

Goal: complete epic 1.2 without provisioning AWS resources. Continue in the existing isolated foundation branch/PR because phase 1.1 is not merged.

## Acceptance and tasks

- [x] Infrastructure: write failing CDK assertions for private encrypted/versioned retained S3, HTTPS-only CloudFront with distribution-scoped read-only OAC, independent dev/prod stacks and invalid stage rejection. Implement only frontend hosting definitions; no API topology decision or deployment. Run test:infra and credential-free synth for eu-north-1.
- [x] Migrations: write failing real PostgreSQL upgrade tests using fictional test-only tables and migration folders. Preserve existing rows/constraints/permissions, reject altered applied history before writes, roll back failed upgrade and allow corrected retry, serialize concurrent migration runners. Keep actual application schema unchanged.
- [x] CI: add infrastructure assertions and offline synthesis to quality job; run all existing gates. Document required-check setup and approval boundary. Verify actual GitHub CI before completion.

## Review focus

No public S3 access or wildcard CloudFront write grants. No shared fixed bucket names between stages. No lookups or AWS credentials needed for synthesis. No upgrade can silently mutate recorded migration history. Concurrent/failed runs must leave data and journal consistent. Migration test fixtures never enter the product schema.

## Execution evidence

Baseline: 1.1 verified in ab60535. Ruling: extend current PR/worktree to avoid a second dependent PR; this means PR #1 will contain both engineering epics. Ruling: static hosting definitions consume the existing frontend architecture; backend network/compute and live OIDC roles remain deferred until account, topology and cost approval. Cost of this boundary: the synthesized frontend alone is not a deployable complete product.

CDK RED: four assertions failed against an empty stack/missing stage validation. GREEN: four pass, including exact distribution-scoped grant and stage isolation.
Migration RED: fixture loading initially absent; after enabling it, history-mutation and concurrent-run assertions failed. GREEN: seven integration tests pass after journal-prefix validation and dedicated-session advisory locking; preservation and rollback tests use actual PostgreSQL.
Synthesis verified with credential files redirected to /dev/null, credential environment variables empty and metadata access disabled. CLI now uses the supported '*' selector, and node --import tsx avoids a sandbox-blocked IPC socket.
Ruling: isolate the CDK optional-property typing incompatibility in infrastructure/tsconfig.json; retain strict and all other checks. Application compiler settings are unchanged.

Independent review: no critical infrastructure findings. Migration review found skipped out-of-order versions and validation of a pre-lock file snapshot. Regression tests reproduced both version cases and changed-file-after-lock-wait behavior before fixes. Runner now snapshots after locking, validates ordered versions/history, and executes the same private snapshot. README's stale CDK status corrected as part of required documentation reconciliation.

Ruling: reviewer did not assess live AWS behavior or backup restoration — these remain deployment prerequisites, not claims of this local harness. Remote CI is verified separately before completion.

Final verification: 30 tests passed (14 API/component/contract, 10 database, 4 infrastructure, 2 browser). Typecheck, lint, formatting, build and no-credential/no-lookup synthesis passed. Actual [GitHub quality run](https://github.com/marcusgustafsson/life-compass/actions/runs/50653651190) passed on `17c7777`. No deferred findings from this review; existing 1.1 minor follow-ups remain recorded separately. No AWS resources provisioned.
