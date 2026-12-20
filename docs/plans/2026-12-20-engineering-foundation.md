# Engineering Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** A Swedish application status screen reaches the real Fastify API and PostgreSQL, with deterministic tests and repeatable local commands.

**Architecture:** First coherent technical slice of the modular monolith. API construction accepts a database probe for tests; actual integration/E2E uses PostgreSQL. No identity or private data is stored in this slice.

**Tech Stack:** pnpm, strict TypeScript, React/Vite, Fastify, Zod/OpenAPI, Drizzle/PostgreSQL, Vitest/Testing Library, Playwright, Docker Compose.

**Spec:** [Requirements](../requirements.md), [architecture](../architecture.md), [testing](../testing-strategy.md), [original brief](../source/kompass-brief.md).

## Global constraints

- Initial UI language Swedish; code and documentation English.
- No Tailwind CSS, shadcn/ui, Material UI, Bootstrap or prebuilt UI component libraries.
- Mandatory Red–Green–Refactor, with executed failure evidence before behavior implementation.
- Local development must work without AWS; no secrets or real household data.
- PostgreSQL remains the source of truth; migrations committed.
- This technical preview is not an authenticated planning feature or an MVP.

## Review focus

- Database unavailable: API returns 503 without leaking connection strings (Task 1).
- Dependency rejection or timeout: sanitized stable unavailable response and bounded wait (Task 1).
- Network/malformed API response: readable Swedish error with retry, not a false ready status (Task 2).
- Keyboard/loading/repeated retry: accessible control and no duplicate in-flight requests (Task 2).
- Fresh checkout and migration replay: deterministic setup and real browser/API/database path (Task 3).

## Task 1: API and database readiness

Files: root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.base.json`, `compose.yaml`, `.env.example`; `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/readiness.test.ts`; `packages/contracts/src/readiness.ts`; `packages/database/src/probe.ts`, `packages/database/src/probe.integration.test.ts`, `packages/database/migrations/0000_probe.sql`. Add package/config files only for these real consumers.

Interfaces: `Readiness = { status: "ready" | "unavailable" }`; `DatabaseProbe = () => Promise<void>`; `buildApp({ probe }: { probe: DatabaseProbe })` returns a Fastify instance. `GET /health/live` returns 200 without querying DB. `GET /health/ready` returns 200/ready on successful probe or 503/unavailable on failure within a documented two-second deadline. Production probe checks the expected migration version using the migration journal; do not create a business table just for a health check.

- [x] Pin supported Node/pnpm/dependency versions after checking compatibility; establish strict compile/lint/format and Vitest scripts. First verify the test harness itself runs.
- [x] Write `readiness.test.ts`: healthy probe → 200 `{status:"ready"}`; rejected probe → 503 `{status:"unavailable"}` with no error/credentials; hanging probe → unavailable at deadline with timer cleanup; liveness remains 200. Run `pnpm --filter @kompass/api test`; record failure due to missing behavior.
- [x] Implement runtime schema and Fastify routes, sanitized errors and bounded probe. Test with injected probe only at the API boundary.
- [x] Write database integration tests: clean migration succeeds; readiness requires expected journal state; replay preserves version without duplicating effects; down database fails. Run `pnpm --filter @kompass/database test:integration` against isolated PostgreSQL and capture correct red failures.
- [x] Implement local Compose, migration runner/journal, restricted connection configuration and real probe. Add meaningful initial SQL only if journal tooling requires it; omit a redundant empty migration file if the selected tool already owns its journal.
- [x] Rerun API and real DB tests to green; verify OpenAPI matches responses. Refactor and run typecheck/lint.
- [x] Commit this independently verified API boundary, with actual test evidence in the task log.

## Task 2: Swedish status screen

Files: `apps/web/src/app.tsx`, `apps/web/src/app.test.tsx`, `apps/web/src/api/readiness.ts`, `apps/web/src/messages/sv.ts`, `apps/web/src/app.module.css`, Vite entry/config; use semantic CSS custom properties with future extraction into tokens.

Interface: `fetchReadiness(signal: AbortSignal): Promise<Readiness>` validates the response with the shared runtime schema, accepts documented 503 as unavailable, and rejects other protocol failures. Screen displays “Kompass”, “Kontrollerar anslutningen…”, “Anslutningen fungerar” or a clear Swedish error and “Försök igen”. Do not display invented household content.

- [x] Write component tests for loading, successful API response, 503/unavailable, rejected fetch and invalid JSON/schema; retry recovers; keyboard activation works; repeated activation while loading does not issue duplicate requests. Run `pnpm --filter @kompass/web test` and record behavior failures.
- [x] Implement screen/API adapter, cancel on unmount, status live region and focus-safe retry; retain a single primary heading. Use native button and semantic HTML.
- [x] Run component tests, typecheck/lint/build and inspect desktop/mobile layout. Document UI limitations.
- [x] Commit the verified screen.

## Task 3: Complete local flow and CI

Files: `e2e/readiness.spec.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`, root scripts and `README.md`. Readiness consumes only the Task 1 API and Task 2 screen.

- [x] Write Playwright test against real web/API/PostgreSQL: heading visible, ready state appears, keyboard retry restores state after a controlled API/database interruption. Run `pnpm test:e2e`; verify failure for unconnected full path before completing orchestration.
- [x] Implement build/start/teardown orchestration with unique test DB/ports, health-based waits and preserved failure traces. Avoid arbitrary sleeps and real user data.
- [x] Add CI running frozen-lockfile install, formatting, lint, typecheck, unit/component/integration/contract tests, production build and this E2E journey. Pin third-party Actions; CI permissions contents:read; no OIDC or deployment in this PR.
- [x] Run from clean install using documented `pnpm install --frozen-lockfile`, `docker compose up -d --wait`, `pnpm db:migrate`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build`. These are planned script names, not currently available commands.
- [x] Manually inspect 320px/desktop layout, keyboard/focus and error announcements; record evidence and unresolved issues.
- [x] Update README, roadmap and task log with actual commands/results. Commit; push and verify actual GitHub CI. Mark phase 1.1 complete only after its full acceptance passes.

## Deferred scope

Phase 1.2 adds applicable CDK assertions/synthesis and fuller migration-upgrade fixtures with real schema. Phase 2 expands the design system and Storybook. Phase 3 implements authentication/authorization before private content. No paid infrastructure or production deploy belongs to this plan.

## Completion evidence

Implemented in commit `353084c`, with [GitHub CI success](https://github.com/marcusgustafsson/life-compass/actions/runs/50650471387). The [execution log](../implementation-log.md) records red/green results, review fixes and deviations: commits were consolidated; schema/runtime grants were introduced as the first meaningful migration; the general UI shell/Storybook remain phase 2. Screenshot and automated keyboard checks were performed; a full manual screen-reader audit is not claimed.
