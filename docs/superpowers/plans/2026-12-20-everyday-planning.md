# Everyday planning implementation plan

> **For agentic workers:** Use executing-plans inline with TDD and one independent final review.

**Goal:** Connect existing goals and annual direction to usable independent tasks, projects and reusable checklists.
**Architecture:** Extend existing goal DTOs compatibly, append immutable goal events, and add workspace-serialized project/task/template resources. Reuse native controls and privacy boundaries across standalone and annual views.
**Tech Stack:** Existing TypeScript/React/Query/Router/Fastify/Zod/PostgreSQL/CSS Modules. No new dependencies.
**Spec:** docs/superpowers/specs/2026-12-20-everyday-planning-design.md

## Global constraints

- Begin after annual-planning review/fixes/CI; retain existing worktree/branch/draft PR under continuous user authorization.
- Server actor, restricted RLS role and workspace lock for all writes. Composite references and no workspace moves.
- Additive migrations preserve existing goal/annual review content, including older schemaVersion=1 snapshots.
- Financial goals are manually entered exact currency amounts with no conversion/forecast/advice; frequency periods are explicit counts, not streaks or scheduled recurrence.
- Swedish externalized strings; native accessible components; scoped cancellable queries, hidden retained drafts during revalidation, actual denial clears them.
- No cloud, production merge, notifications, recurrence/calendar, weekly planning, uploads or AI in this plan.

## Review focus

- Existing annual snapshots with old goal DTOs must still render after type/ownership/date expansion.
- Every future-facing goal change must preserve event history and invalidate all linked annual-plan versions.
- Task parent changes and template application must stay safe under competing writes and cannot silently lose checklist entries.
- Same-user membership in two groups must never permit cross-workspace links or new assignments to departed members.
- Unrelated edits and transient authorization checks must not discard in-progress forms; changed actors/workspaces must discard them.

### Task 1: Expanded goals, immutable history and standalone goal view

Files: contracts/annual.ts and new goal-history contracts as needed; migration0009_goal_history; database/annual.ts and goal-history.ts; API annual/goal-history routes; web/planning/goal-panel.tsx, annual-forms.tsx and standalone goals page; contract/router/browser tests.
Interfaces: Goal adds optional nullable startDate,targetDate,assigneeId,assigneeName plus currency, periodStart,periodEnd,targetCount,currentCount as type-specific fields. New live DTOs always populate them; old captured DTOs accept omission. GoalInput adds the editable fields and optional updateReason<=2000. Goal event {id,goalId,recordedAt,authorId|null,authorName|null,kind:'created'|'updated'|'milestone_progress'|'imported_baseline',schemaVersion:1,snapshot:Goal,reason}. GET workspace/goals/:goalId/history?before=<event UUID> returns {events,nextCursor}, at most 50 newest-first; a cursor must belong to this goal. Financial requires currency /^[A-Z]{3}$/ and exact amounts <=2 decimals; frequency requires date bounds and integer counts <=1,000,000,000. History runtime grants SELECT/INSERT only; events copied by the goal mutation transaction. Milestone changes append derived-progress events for affected milestone goals in their transaction without fabricating a metadata version change. Routes /workspaces/:id/goals.

- [x] RED contracts and real-PG history/upgrade/authorization/type tests; expect missing fields/events. Include old snapshot parse, milestone-derived history, pagination/cursor ownership, open-history refresh and linked-plan invalidation.
- [x] GREEN additive migration, input validation, explicit DTOs, immutable events and history endpoint. Verify exact amounts and bounded periods.
- [x] Characterize existing annual goal editor/cards before extracting shared panel. RED standalone view/history browser flow and all expanded types.
- [x] GREEN reusable goal panel, owner/dates/type fields and history UI; verify annual review compatibility, browser/static/integration checks; commit.

### Task 2: Lightweight projects and independent tasks

Files: contracts/everyday.ts; migration0010_projects_tasks; database/everyday.ts; API everyday-routes.ts and integration tests; web/everyday projects/tasks/components/messages/styles; router/return-path contracts; e2e/everyday.spec.ts.
Interfaces: Project {id,workspaceId,title,description,outcome,areaId,goalId,assigneeId,assigneeName,status,startDate,targetDate,archived,version}. Task {id,workspaceId,title,description,dueDate,plannedDate,priority,assigneeId,assigneeName,areaId,goalId,milestoneId,projectId,parentId,status,completedAt,checklist:[{id,text,done}],archived,version}. Read paths workspace/projects and workspace/tasks; POST same creates, POST /:resourceId/edit updates with expectedVersion. Quick-create task requires title only; defaults inbox, null links/dates/owner, normal priority, empty checklist. POST full edit preserves explicit same-workspace validated links. Root-only parent hierarchy enforced under lock. Project detail route /workspaces/:id/projects/:projectId and validated task project/goal query parameters preserve deep links through sign-in. Add workspaces.time_zone default Europe/Stockholm with authorized column-scoped update; GET/POST workspace/planning-settings exposes only {timeZone}. Task projections include one server-derived asOf date in this persisted zone. Annual-plan zones remain independent; calendar instants remain 6.2.

- [x] RED real-PG CRUD/version/FK/removed-member/active-link/date/time-zone/hierarchy tests and title-only quick capture. Expect absent routes/tables.
- [x] GREEN constrained tables, authorized DTOs/CRUD, historical assignee names, server completion times and linked-resource validation. Verify upgrade preservation.
- [x] RED two-account browser private/shared capture→organize→subtask/checklist→complete/reopen/archive, conflict recovery and delayed scopes.
- [x] GREEN task inbox/filter/editor, hierarchy/checklists and project editor/filter links with responsive/keyboard/axe checks; verify and commit.

### Task 3: Checklist templates, linked projections and completion

Files: migration0011_checklist_templates; everyday contracts/store/routes/UI; overview and project projections; tests/docs.
Interfaces: Template {id,workspaceId,title,entries:string[1..30],archived,version}; GET/POST workspace/checklist-templates, POST /:id/edit. POST workspace/tasks/:taskId/apply-template {templateId,expectedVersion} appends independent fresh UUID checklist entries under workspace lock/version. GET workspace/everyday-summary returns real task inbox/open/attention counts and project links only from authorized resources; no task text leaked into foreign workspaces. Project filter includes real authorized tasks and non-paused/non-archived progress denominator.

- [x] RED template-copy independence, stale double application, entry bounds, cross-workspace and archived-template tests; expect absent paths.
- [x] GREEN template lifecycle/copy and projections; RED browser template application/edit independence and overview/project links then GREEN native UI.
- [x] Verify all phase 6.1 end-to-end/authorization/accessibility/upgrade/static/build tests; update ADR/domain/roadmap/evidence; commit.

### Task 4: Independent review, delivery and continuation

- [ ] One independent whole-branch review with focus on this slice and inherited annual/session boundaries; reproduce Important/Critical findings RED→GREEN in one fix pass.
- [ ] Complete local suites/builds/synth, docs and honest boundaries; push existing draft PR, verify both CI runs, apply reviewed local migrations.
- [ ] Preserve every ruling/deferred minor, remove only this plan scratch and continue the next authorized roadmap subsystem.
