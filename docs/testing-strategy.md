# Testing strategy

## Mandatory Red–Green–Refactor

Before implementation, define acceptance, write the relevant behavior test, execute it and record a failure caused by the absent behavior. Then implement, refactor and rerun. Missing dependencies are setup failures, not evidence of a valid red test. Regression tests precede bug fixes. Characterize existing untested behavior before refactoring.

## Layers

| Layer          | Tool                                          | Purpose                                                                     |
| -------------- | --------------------------------------------- | --------------------------------------------------------------------------- |
| Unit           | Vitest                                        | Goal metrics, milestones, statuses, periods and validation                  |
| Component      | React Testing Library + Vitest                | User interaction, accessibility, loading, empty and error states            |
| Integration    | Vitest + Fastify inject + isolated PostgreSQL | Migrations, transactions, authorization and RLS using restricted role       |
| Contract       | Zod/OpenAPI validation                        | Requests/responses, frontend compatibility and non-leaking response fields  |
| E2E            | Playwright                                    | Real browser/API/database core journeys, two users and multiple workspaces  |
| Design system  | Storybook                                     | Interaction, accessibility and selected visual regression baselines         |
| Infrastructure | AWS CDK assertions                            | IAM trust, private storage/networking, encryption and deployment boundaries |

Prefer Testcontainers or isolated Docker Compose PostgreSQL per run. Deterministic fictional fixtures only. No production DB credentials. Control time explicitly in unit tests; do not freeze browser dates without accounting for time zones.

## Regression ownership

| Scenario                                                              | Owning phase        |
| --------------------------------------------------------------------- | ------------------- |
| User A denied B's personal reads/writes; household owners also denied | 3                   |
| Shared members allowed, unrelated/revoked members denied              | 3                   |
| Workspace/user switch, late responses and cache cleanup               | 3                   |
| Pool reuse/rollback cannot retain another actor's RLS context         | 3                   |
| Personal/shared and year-specific plans remain independent            | 5                   |
| Goal updates refresh dashboard; concurrent edit conflicts handled     | 5–6                 |
| Milestone completion updates correct annual/quarterly counts          | 5                   |
| Recorded review immutable after goal/milestone changes                | 5                   |
| Q1 review recorded in April with explicit period                      | 5                   |
| Private calendar details excluded from shared availability            | 6, 9                |
| Recurrence at DST gaps/overlaps and zone changes                      | 6                   |
| Retry jobs without duplicate notifications/data                       | first worker, 6/9   |
| External token/consent revocation blocks sync and disclosure          | 9                   |
| Migration upgrade preserves existing records                          | every schema change |
| Account export/deletion and recovery restore                          | before hosted beta  |

## CI and release gates

Typecheck, lint, formatting, unit/component/integration/contract tests, applicable E2E, CDK assertions/synthesis and production build must pass as introduced. Required status checks must use stable names. A skipped security test does not count as passing. Never deploy from pull_request_target with untrusted checkout.

Run E2E against the built application and real API/database before release, with mobile and desktop cases. Keyboard/screen-reader usability requires manual review in addition to automated accessibility tests. Security controls must be tested at both transport and database boundaries.

Phase 0 is documentation-only: check links, source fidelity and consistency. No software tests can pass before software/test infrastructure exists. Record each executed check, failure, blocker and unverified flow in the roadmap.

## Implemented phase 1.2 checks

`pnpm test:infra` checks the synthesized frontend stacks for private/versioned/encrypted retained assets, scoped CloudFront read access, TLS and dev/prod separation. `pnpm infra:synth` emits templates without AWS lookups or deployment. Both run in the credential-free `quality` job.

PostgreSQL upgrade fixtures exercise preservation of fictional records, exact decimals/timestamps, constraints and runtime grants; replay; failure rollback and corrected retry; serialization of concurrent runners; rejection of changed applied history, unordered versions and files changed while waiting for the migration lock. Fixtures remain outside product migrations.

## Implemented phase 2.2 checks

`pnpm build:storybook` builds the isolated developer catalog; `pnpm test:storybook` serves that artifact and tests eight real component/composition examples in four viewport/theme combinations, plus generated documentation checks. No DB fixture or mocked API is needed. Tests verify observable keyboard activation counts, disabled behavior, pending semantics, status text/live-region semantics, neutral empty content, error-to-ready focus retention, no horizontal overflow and zero axe A/AA violations. Screenshots support visual inspection; they are not snapshot assertions or a complete WCAG audit.

CI keeps Storybook build/test under the existing `quality` check. Storybook's Accessibility panel is for interactive inspection; CI failure is enforced by Playwright/axe rather than an unconfigured addon test runner. App E2E remains responsible for real service failure/recovery and responsive shell behavior.
