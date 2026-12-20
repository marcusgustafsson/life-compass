# Engineering foundation execution log

Plan: docs/plans/2026-12-20-engineering-foundation.md

Pre-flight: Task 1 produces Readiness and HTTP status codes consumed by Task 2; Task 3 exercises the same real path. No interface conflict.

Ruling: use /private/tmp/kompass-foundation for the isolated worktree to keep the original workspace unchanged. Branch feat/engineering-foundation.
Ruling: use Node 26.3.0 (installed, supported major) and pnpm 12.28.0; dependencies pinned from registry. A future patch update must be verified by CI.
Ruling: first migration establishes application schema and restricted runtime grants, not a fictional business/probe table. Compose initialization owns local-only credentials. Future migrations extend the real domain.

Task 1: in progress. Baseline had documentation only, no tests.

API RED: 4 route assertions failed (404 instead of 200/503); GREEN: 4 passed. Database RED: 3 failed against real PostgreSQL (no required migration, missing journal, unreachable dependency falsely accepted). Harness discovery originally included dependency tests; corrected node_modules exclusion before recording application RED. TypeScript pinned to 6.0.3 to satisfy typescript-eslint peer range; pnpm 12 uses allowBuilds, explicitly allowing only esbuild.

Task 1 GREEN: 5 API/contract tests and 3 real PostgreSQL integration tests passed. OpenAPI endpoint test first failed with 404, then passed against generated response schema. Typecheck passed.

Task 2 RED: 7 component tests failed on absent loading/error/retry behavior. GREEN: all 7 passed. Focus restoration after disabling the retry button was corrected while its regression test remained red. Desktop/mobile screenshots inspected; no horizontal overflow; keyboard focus ring visible.

Task 3 RED: both real browser journeys failed because the built frontend was not connected to the API (error instead of ready). GREEN: desktop and mobile passed after adding built API orchestration with random ports and isolated databases; actual database grant interruption verified recovery. Production build passed.

Ruling: task-specific commits are consolidated into one coherent engineering commit after end-to-end verification; shared toolchain files changed across all three tasks. Cost: less granular cherry-picking.
Ruling: React Router, Storybook and extracted design-system packages wait until navigation/components have a real consumer in phase 2; TanStack Query is used now. No dummy migration/business table.

Remaining: final lint/format/clean-install checks, independent review, actual GitHub CI, and documentation reconciliation. No screen-reader audit or cloud provisioning claimed.

Independent review found three important issues. Offline recheck and same-turn duplicate retry tests both failed before fixes (stale ready status; three requests instead of two). Fixed with networkMode always, explicit ready data and cancelRefetch false. Docker health check now uses TCP, preventing false readiness during initialization. Verify with a new isolated Compose project/volume.

Final: minor (deferred): unused web package export points to app.ts rather than app.tsx; app is not consumed as a package.
Final: minor (deferred): OpenAPI status union is broader than each HTTP status; the runtime and client enforce correct pairings. Tighten before generated clients.
Final: Ruling: reviewer declined future authentication, workspace authorization and cloud deployment — explicitly deferred domains, no private data exists in this technical slice. Cost: this slice cannot be used with private household data.

Fresh initialization verification: separate kompass-fresh-verification Compose project and new volume started healthy through TCP; all 3 integration tests passed immediately. Disposable verification database/volume removed; normal local development data retained.

Local verification: frozen install, db:migrate, 14 unit/component/contract tests, 3 integration tests, 2 Chromium desktop/mobile E2E, typecheck, lint, formatting and production build. GitHub CI passed for implementation commit `353084c`: https://github.com/marcusgustafsson/life-compass/actions/runs/50650471387 .

Final verification: 14 unit/component/contract, 3 PostgreSQL integration and 2 built browser tests pass after review fixes. CI passed on a fresh Ubuntu runner. `pnpm dev` verified with HTTP ready response through the frontend proxy. Text contrast ratios: body 13.44:1, muted 5.86:1, button 10.14:1, focus 5.81:1. Chromium emits only an inherited FORCE_COLOR/NO_COLOR environment warning, not an application failure.

The branch and worktree are retained for PR feedback. Public technical readiness endpoints intentionally have no authentication; there are no personal records/endpoints. No production readiness or deployment is claimed.
