# Annual planning implementation plan

> **For agentic workers:** Use executing-plans inline with TDD and one independent final review.

**Goal:** Deliver the complete independent personal/shared annual-planning and recorded-review journey.
**Architecture:** Workspace-serialized PostgreSQL content with composite references, versioned resources and immutable review JSON; URL-year React views use the established native components and revalidation boundary.
**Tech Stack:** Existing TypeScript/React/Query/Router/Fastify/Zod/PostgreSQL/CSS Modules. No new dependencies.
**Spec:** docs/superpowers/specs/2026-12-20-annual-planning-design.md

## Global constraints

- Start after core-planning review/CI completes; retain existing worktree/branch/draft PR. User authorized continuous roadmap execution and routine decisions.
- Server actor, restricted RLS role and lock_content_workspace on every write/capture; no resource moves or inferred private access.
- Only additive reviewed migrations; preserve prior content. Exact decimal strings for numeric goal values; no financial advice or mixed-score aggregation.
- Swedish externalized messages; native accessible controls; scoped, cancellable queries and hidden retained drafts during revalidation; actual denial clears them.
- No cloud provisioning, merge, notifications, calendar connections, projects/tasks or AI in this phase.

## Review focus

- Concurrent goal edits linked to several years must invalidate each affected plan version and never overwrite a stale review capture.
- Cross-workspace IDs and removed assignees must be rejected even when the caller belongs to both groups.
- Decreasing numeric targets, paused-only milestones and local midnight must produce truthful progress/overdue output.
- A recorded review and its contributions must remain unchanged after subsequent resource edits or appended revisions.
- Switching workspace/year while requests are delayed must never restore old records or drafts.

### Task 1: Annual plans and foundational goals

Files: contracts/src/annual.ts; database/migrations/0006_annual_plans.sql and journal; database/src/annual.ts and annual-metrics.ts; API annual-routes.ts and annual.integration.test.ts; web/planning/annual-page.tsx, annual-forms.tsx, annual-messages.ts; router/return-path contracts; e2e/annual.spec.ts.
Interfaces: AnnualPlan{id,workspaceId,year,timeZone,vision,theme,priorities,more,less,quarters:[{quarter,theme,priorities}],version}; Goal{id,workspaceId,type,title,description,motivation,areaId,status,baseline,current,target,unit,archived,version}; same-workspace annual_plan_goals. Year reads return {plan:AnnualPlan|null,goals:Goal[]} after workspace authorization; a missing year is an authorized empty state. GET/POST /api/workspaces/:id/plans/:year; POST /api/workspaces/:id/plans/:year/edit with expectedVersion; GET/POST /api/workspaces/:id/goals; POST /api/workspaces/:id/goals/:goalId/edit; POST plan/:year/goals {goalId,attached:boolean,expectedVersion} attaches/detaches. Numeric fields are canonical dot-decimal strings or null according to type; UI accepts localized decimal input and preserves exact stored values.

- [ ] RED metrics/contracts for decimal bounds, decreasing goals, qualitative omission and bounded year deep links. RED real API/RLS tests for unique year, isolated years/workspaces, stale versions, links/FKs, active area validation and goal edits bumping all linked plans. Expect absent routes/tables.
- [ ] GREEN migration/store/routes/metrics, strict input/DTOs and conflict mapping. Verify upgrade preservation and integration.
- [ ] RED browser private/shared year creation/edit, guided prompts and all three goal types, workspace/year switches and retained conflict drafts. Expect missing UI.
- [ ] GREEN year page/forms/native navigation and overview links. Verify unit/integration/browser/static checks; commit.

### Task 2: Milestones, progress and accessible views

Files: migration0007_milestones; annual contracts/store/metrics/routes; web/planning/milestones.tsx, year-wheel.tsx; tests.
Interfaces: Milestone{id,workspaceId,planId,title,description,successDefinition,targetDate,areaId,goalId,assigneeId,assigneeName,status,completedAt,archived,version}; optional IDs nullable. GET/POST plan/:year/milestones and POST /:milestoneId/edit. Read projection includes asOf local date, transparent progress, overdue and quarterly counts. Assignee lookup only current authorized members.

- [ ] RED actual FK/authorization/version/date/assignee tests and deterministic time-zone/decreasing/zero-denominator metrics. A departed assignee retains recorded attribution but cannot receive a new assignment.
- [ ] GREEN constrained tables/CRUD/projections, server completion time and affected plan versions; verify all relevant integration cases.
- [ ] RED browser create/update/complete/reopen/pause, wheel month selection and equivalent timeline/counts, 320px keyboard/axe. Expect absent controls.
- [ ] GREEN month wheel, timeline/detail and milestone editor, linking only implemented resources. Verify all app/static checks; commit.

### Task 3: Immutable reviews and integrated journey

Files: migration0008_annual_reviews; annual contracts/store/routes; web/planning/reviews.tsx; API/browser/upgrade tests; overview summary links.
Interfaces: own versioned Contribution{planId,periodType,periodIndex,body,authorId,authorName,version}; POST contribution for selected period with expected version; POST plan/:year/reviews {periodType,periodIndex,expectedPlanVersion,conclusion,nextSteps}; GET plan/:year/reviews. Review{id,periodStart,periodEnd,recordedAt,revision,authorName,schemaVersion:1,snapshot:{plan,goals,milestones,contributions,conclusion,nextSteps}}. Same-period corrections append revisions; runtime has no update/delete grants.

- [ ] RED real-PG capture/immutability/contribution ownership/FK/removed-member tests, Q1 recorded later and revision preservation. Hold the workspace lock deliberately during an edit/capture race and verify the waiting request sees the committed version. Expect absent routes.
- [ ] GREEN serialized capture, immutable snapshots and revision/contribution lifecycle with precise period dates.
- [ ] RED two-adult browser journey through private/shared plans, completion, Q1 review, later edits, unchanged snapshot and year/context changes with delayed responses. Outsider denied. Expect missing review flow.
- [ ] GREEN contribution/history/comparison UI and authorized overview summaries; verify complete browser/accessibility/upgrade suite; commit.

### Task 4: Review, delivery and continuation

- [ ] Independent whole-branch review focusing on new annual planning and shared session/content boundaries. Important/Critical findings require reproducing RED→GREEN tests.
- [ ] Update roadmap, domain/architecture/security/ADRs and exact verification evidence, preserving deferred minors and rulings.
- [ ] Full local tests/builds/static/synthesis, push existing draft PR and verify both CI runs. Apply tested additive migrations locally. Continue next authorized roadmap subsystem without a permission pause.
