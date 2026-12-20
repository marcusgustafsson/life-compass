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

## 2026-12-20 — Accounts, groups and invitations (3.1–3.2)

Implemented the user's group model for families/friends: independent accounts and personal workspaces, multiple groups, email-bound shareable links, explicit acceptance, seven-day expiry, revocation, member removal, ownership transfer and leaving. No invitation mail is sent. Personal read-sharing and separately editable group content remain with future content modules; membership alone exposes no personal workspace.

Identity uses a Cognito/OIDC adapter and server-side PostgreSQL sessions; local preview uses clearly fictional `.test` accounts. Production configuration rejects local auth. Cognito resources/live interoperability have not been provisioned or verified. See [ADR 0008](adr/0008-accounts-groups-and-invitations.md) for precise hosted setup and release gates.

TDD evidence: missing database functions, three absent API journeys and the missing account page were observed failing before implementation. Missing Field catalog entries also failed before their examples were added. Final review identified elevated runtime credentials, stale data after cross-tab identity changes/denied actions, and ambiguous verified emails. Each received a reproducing failing test, a fix and full-suite verification. A separate upgrade test preserves existing account IDs, groups and private workspaces through migration 0002. Previously applied migration files were not edited.

Final local verification: **109 passing tests** — 24 unit/API/component/contract, 27 PostgreSQL integration, four infrastructure assertions, ten built app browser tests, and 44 built Storybook checks. Typecheck, lint, formatting, production build and credential-free CDK synth passed. Desktop/mobile group views and focus states were visually inspected in light/dark themes. Browser tests include the complete two-account journey, remote removal without manual reload, and delayed responses across logout/account switch. The local migration was applied and the running API returned ready/development session state.

Independent review's two minor test additions are deferred: inline Field Docs associations/contrast (standalone examples are covered), and direct late session-store write after database expiry (normal expiry and late writes after logout/rotation are covered). No remaining Critical/Important findings are unaddressed. Manual assistive-technology auditing remains a release gate.

Review scope decisions: live Cognito/networking stays a separate release verification step; goals/reflection sharing cannot yet be used; invitation links are shared manually per the user's choice. Final documentation, CI and infrastructure checks remain delivery obligations, not deferred functionality. GitHub CI passed for the initial implementation commit `a4c9b98`: [quality run](https://github.com/marcusgustafsson/life-compass/actions/runs/50664936702). The branch and draft PR #1 remain open; no merge or deployment was performed.

CI follow-up: a parallel run for documentation revision `195b07a` exposed a concurrent first-read race after login: two tabs initialized different CSRF state, causing an otherwise valid onboarding save to return 403. A deterministic two-request PostgreSQL/API regression failed before the fix. Both identity adapters now initialize CSRF state before publishing the rotated session. All 109 tests pass locally, and the previously intermittent browser scenario also passed ten repeated desktop/mobile executions. Latest revision verification is visible in [PR #1 checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks).

## 2026-12-20 — Workspace selection and authorized overview (3.3)

Implemented `/overview` and `/overview/:workspaceId`: Mitt liv, selected group and Samlad översikt. Cards show independently authorized workspace metadata, role and member count, with real account/group-management links. URL state survives refresh/history and sign-in. No planning metrics, content-sharing controls, content tables or migrations were introduced.

The API projects authorized summaries in one PostgreSQL statement through the existing session actor, restricted runtime role and transaction-local RLS context. Tests cover two memberships, personal/outsider denial, malformed/missing IDs, ownership transfer, member removal, direct database isolation and pooled identity reset. Future content modules must add and test their own authorization and composite workspace/resource foreign keys.

TDD evidence: missing projection routes/return paths and missing browser/catalog UI failed before implementation. Independent final review found cached offline authorization, stale selector memberships after a context switch and focus lost when returning to combined. Three browser regressions reproduced those failures before the fix. Overview requests now attempt the network even when offline, refresh choices per context and preserve the native selector with only a safe loading option during revalidation. Recovery rechecks authorization; neither cached cards nor revoked labels are treated as current access. Native keyboard tests use type-ahead, avoiding a headless macOS system-popup limitation without custom keyboard handlers.

Final local verification: **131 tests** — 25 unit/API/component/contract, 29 real PostgreSQL integration, four infrastructure assertions, 20 built app browser tests and 53 built Storybook checks. Typecheck, lint, formatting, app/catalog builds and credential-free synthesis passed. App coverage includes light/dark desktop/mobile axe, URL/history, delayed responses, offline recovery and removed membership. Desktop light and mobile dark overview screenshots were visually inspected. This is not a full manual assistive-technology audit.

One minor usability follow-up is deferred: a group named “Samlad översikt” duplicates the combined selector label. Ordinary same-name groups already receive distinguishing suffixes. No Critical/Important review findings remain after the regression fixes. Documentation outside the reviewed commits was verified by the implementer. Live Cognito and AWS deployment remain separate release work; no cloud provisioning, merge or deployment occurred.

Delivery remains on draft [PR #1](https://github.com/marcusgustafsson/life-compass/pull/1). Latest push and pull-request CI results are available through [Actions](https://github.com/marcusgustafsson/life-compass/actions) and [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks). The next product slice is phase 4.1 Life Compass.

## 2026-12-20 — Core planning and selected sharing (4.1–4.3)

Implemented configurable personal/group Life Compasses with optimistic editing and archive, immutable Life Wheel assessments with qualitative text and stable-area comparisons, and explicit selected-field sharing into groups. Every workspace card links to its compass, wheel and shared reflections. The author can revoke a copy after leaving; recipients cannot edit it or follow private source IDs. Native bar controls and an equivalent table avoid a misleading aggregate life score.

Migrations 0003–0005 add forced-RLS content tables and same-workspace composite foreign keys. Content writes serialize against membership removal and capture; runtime grants prohibit moving items, mutating submitted history or appending entries after capture. Upgrade fixtures seed accounts/groups, then compass data, then assessments at their original migration versions and verify preservation through the remaining upgrades and replay. No applied migration was rewritten.

TDD evidence: missing compass, assessment and sharing endpoints and browser flows failed before implementation; missing Textarea examples also failed first. A direct runtime append to submitted history was reproduced and blocked with a creation-transaction guard. The independent final review found lost drafts during revalidation, stale group content after denied conflict reload and changed author names after sharing preview. Each received a failing regression and a fix. Forms remain hidden/inert while permissions are rechecked, and denial or scope change discards them. Publication rejects a stale expected author name and requires a fresh preview. An existing offline recovery regression also caught the need to explicitly refetch on reconnect after retaining mounted drafts.

Final local verification: **164 tests** — 26 unit/API/component/contract, 39 real PostgreSQL integration, four infrastructure assertions, 34 built application browser tests and 61 built catalog checks. Typecheck, lint, formatting, builds and credential-free synthesis passed. Compass, wheel and sharing screenshots were inspected at mobile/desktop in light/dark themes; axe and native keyboard assertions passed. The larger API suite isolates each scenario's rate-limit IP state while retaining production limits.

Two minor follow-ups remain: archive/restore conflict presentation has no dedicated card-refresh action, and the concurrent capture test could use a deliberately held lock rather than accepting either valid serialized name. No Critical/Important findings remain. Live Cognito, hosted recovery and production rollout stay behind release gates; annual planning is a separate next slice. Final documentation is checked by the implementer rather than the independent reviewer. See [ADR 0009](adr/0009-core-planning-and-selected-copies.md), the [plan](superpowers/plans/2026-12-20-core-planning.md), and [PR #1 checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks) for delivery status.

## 2026-12-20 — Annual planning and recorded reviews (5.1–5.4)

Implemented independent workspace/year plans, editable annual/quarterly direction, reusable qualitative/numeric/milestone goals, goal links, milestones with historical assignees and completion times, derived time-zone-aware overdue/counts, native interactive year wheel with timeline/month detail, own group contributions and immutable recorded period reviews with revisions/comparison. The overview now links actual years and displays authorized counts/latest review metadata.

TDD: missing annual routes, metric stubs and year page failed before implementation; missing milestone routes, progress counts and UI failed before implementation; missing contribution/review routes, blocked-capture behavior and review controls failed before implementation; missing summary endpoint/link failed before implementation. A visually observed mobile month-button overlap received a failing bounding-box test and layout correction. Exact decimal arithmetic, decreasing targets, zero denominator, paused exclusion, time-zone boundaries, year limits, workspace isolation, stale versions, same-workspace foreign keys, departed assignees, contribution ownership, immutable revisions and explicit period dates are covered. A held database lock deliberately exercises a waiting capture after a goal/version change. Upgrade fixtures preserve earlier plans/goals and milestones through later migrations. Browser journeys cover two adults, separate private/group plans, Q1 recorded later, unchanged snapshots after edits, keyboard month selection, conflicting drafts, year switches and delayed old-year responses.

Independent review identified three Important client defects: denied child reload left other group content visible, a fresh plan version could coexist with stale visible milestones/time-zone calculations, and milestone archive/late-save responses could discard another editor draft. Ten browser scenarios and the missing unified projection endpoint were observed failing before fixes. The annual view now uses one workspace-locked projection; explicit denial resets the workspace/account boundary, and successful annual, goal, milestone, contribution and capture writes close only the submitted editor instance. Local verification after the fix pass: **209 passing tests** (33 unit/API/component/contract, 49 real PostgreSQL, 4 infrastructure, 62 app browser, 61 catalog). Frozen installation, typecheck, lint, formatting, application/catalog builds, synth and diff checks pass. Migrations 0006–0008 applied locally and `/health/ready` returns ready. Both GitHub runs are verified as the final delivery gate; see [PR checks](https://github.com/marcusgustafsson/life-compass/pull/1/checks).

Deferred minors: detaching a foreign/missing goal succeeds without changing links but bumps the plan version; numeric goals allow an empty unit. Review scope rulings retain the local-only deployment boundary and phase 8 retention/export/recovery gates. Runtime/accessibility/CI checks are verified by the parent; cryptographic algorithm analysis is outside this functional review. No hosted Cognito, AWS provisioning, merge or real integrations were performed.
