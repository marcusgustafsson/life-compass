# Core planning implementation plan

> **For agentic workers:** Use executing-plans inline with TDD and one independent final review.

**Goal:** Deliver configurable personal/shared direction, immutable assessment history and deliberate read-sharing.
**Architecture:** Existing Fastify sessions and PostgreSQL RLS, explicit content tables/composite references, workspace-scoped React pages and native controls.
**Tech Stack:** Existing TypeScript/React/Query/Router/Fastify/Zod/PostgreSQL/CSS Modules. No new dependencies.
**Spec:** docs/superpowers/specs/2026-12-20-core-planning-design.md

## Global constraints

- Preserve existing worktree/branch and draft PR; user delegated routine decisions and asked not to stop for intermediate approvals.
- Private content never follows group membership; current server actor and restricted transaction-local RLS on every operation.
- No applied migration edits, no direct content moves, no mutable submitted snapshots.
- Swedish externalized messages; semantic native controls; version conflict preserves draft; scoped/cancelable caches.
- No deployment or content from real users. Continue annual planning in a separate plan after this one.

## Review focus

- A removed group member must not save a previously opened draft or keep reading stale records.
- Concurrent area edits and assessment capture must produce one consistent snapshot; archived/foreign areas are rejected.
- A stale compass version must not overwrite another member's changes.
- Shared payloads must contain exactly the previewed fields and no source identifiers or omitted notes.
- History comparisons must match stable IDs even after rename/archive, with missing entries distinguished from zero.

### Task 1: Compass vertical slice

Files: packages/contracts/src/planning.ts; packages/database/migrations/0003_compass.sql and journal; packages/database/src/planning.ts; apps/api/src/planning-routes.ts and identity registration; apps/api/src/planning.integration.test.ts; apps/web/src/planning/{compass,shared,messages}.tsx/ts, styles; design-system Textarea and catalog; e2e/planning.spec.ts.
Interfaces: CompassItem{id,workspaceId,kind,title,description,desired,principles,archived,version}. GET/POST /api/workspaces/:id/compass; POST /api/workspaces/:id/compass/:itemId with expectedVersion. Store createPlanningStore(pool) with readCompass, createItem, updateItem. Content transaction lock function enforces current workspace permissions.

- [ ] RED API/real-PG tests: private/group CRUD and archive, stranger/member-private denial, stale version 409, invalid/oversize input400, removed member write denial, direct RLS and no workspace reassignment; upgrade preserves account/group rows. Run focused integration suite; expect missing routes.
- [ ] GREEN contracts/migration/store/routes and conflict mapping. Run integration/typecheck.
- [ ] RED built browser create/edit/archive, personal/group independence, draft conflict and mobile/keyboard forms. Observe absent routes.
- [ ] GREEN pages, native Textarea, overview links and deep-link allowlist. Add catalog label/hint/theme test. Verify app/catalog/static checks; commit.

### Task 2: Immutable wheel and history

Files: migration0004_assessments and journal; planning contracts/store/routes; apps/web/src/planning/wheel.tsx and chart.tsx; API/browser tests.
Interfaces: Assessment{id,workspaceId,title,assessedOn,recordedAt,entries:[{areaId,areaTitle,satisfaction,importance,desired,priority,reflection,improvement}]}. GET/POST /api/workspaces/:id/assessments. createAssessment validates active same-workspace area and snapshots title under workspace lock; list includes immutable history.

- [ ] RED real-PG/API tests for snapshots, cross-workspace FK, invalid/duplicate/archived areas, immutability grants, concurrent capture/edit; expect absent endpoint.
- [ ] GREEN relational capture/query and schemas. Verify integration and upgrades.
- [ ] RED browser record, rename/archive area, create next assessment, compare stable IDs/missing values; inspect chart/table equality and keyboard access. Observe missing UI.
- [ ] GREEN interactive bar/table/history/form. Verify built browser/axe/static checks; commit.

### Task 3: Selected read-sharing

Files: migration0005_shared_assessments; planning contracts/store/routes; apps/web/src/planning/sharing.tsx; API/browser tests.
Interfaces: POST /api/workspaces/:id/assessments/:assessmentId/share {destinationWorkspaceId,title,areaIds,fields}; GET /api/workspaces/:id/shared; GET /api/published-assessments; POST /api/published-assessments/:id/revoke. SharedCopy{id,title,assessedOn,publishedAt,authorId,authorName,destinationName,entries:[{areaTitle,selected fields only}]}; no source IDs.

- [ ] RED exact selection, no notes/source IDs, source must be own personal, group membership required at publish/read, copy immutable after source rename, recipients cannot revoke, author can revoke after removal without group access. Run API tests; expect absent routes.
- [ ] GREEN transactional copy from allowlist, author management and RLS. Verify direct DB denial and upgrade preservation.
- [ ] RED two-account browser preview with no default fields, confirm selected copy, read-only recipient, revoke and refresh; private notes absent. Observe missing controls.
- [ ] GREEN sharing UI and overview links; full app/catalog/static verification; commit.

### Task 4: Review and delivery

- [ ] Independent whole-branch review focused on this plan and integration. Important/Critical findings require failing regressions and fixes.
- [ ] Update architecture/security/domain/roadmap/evidence with exact implemented boundaries and deferred minors/rulings.
- [ ] Run all test suites/builds/static checks, push existing branch/draft PR and verify both CI runs. Preserve development worktree. Continue next roadmap subsystem without an approval pause.
