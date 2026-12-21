# Weekly planning implementation plan

> **For agentic workers:** Use executing-plans inline with TDD and one independent final review.

**Goal:** Deliver personal/group weekly priorities, recovery intentions, schedule context, individual reflections and immutable weekly reviews without requiring a full calendar or annual plan.
**Architecture:** A Monday-anchored weekly plan and typed priority rows reuse workspace authorization/locks. Calendar/task facts remain in their existing tables. Immutable review revisions capture an accepted server projection with a bounded version/content vector and stable request UUID. Native Swedish UI uses existing design-system controls and scoped query/privacy patterns.
**Tech Stack:** Existing TypeScript/React/Query/Router/Fastify/Zod/PostgreSQL/CSS Modules. Server Temporal is reused only for timezone projections; no new dependencies.
**Spec:** docs/superpowers/specs/2026-12-21-weekly-planning-design.md

## Global constraints

- Begin implementation only after recurrence review fixes/local migration/functional checks and both exact-HEAD CI runs pass. Retain worktree/branch/draft PR; no merge/cloud/external service/messages.
- Week is a Monday ISO date with all 7 civil days within 1900..2200. Navigation uses dates, not ambiguous year/week-number pairs. The server owns today and timezone. Changing URL/week/workspace discards only that scope's editor and cancels its stale continuation.
- No annual plan prerequisite. A plan may have0 priorities; max 7 priorities. Titles1..80, why/notes max 4000. Optional area/role/value/goal links must be same-workspace, correct kind/current when newly assigned; unchanged historical links remain identifiable. No life/productivity score.
- ForcedRLS, composite FKs for every relational link, column-scoped runtime writes, lock_content_workspace and optimistic versions. Read-only GET creates no rows.
- Calendar/tasks remain ordinary independently edited resources. Weekly scheduling links to real calendar/task editors. Conflicts are timed interval overlap, half-open endpoints; all-day events/tasks do not imply occupied hours. Show objective overlaps without inferred overload.
- Reviews are explicit preview/confirmation and immutable revision snapshots. Keep individual contributions author-owned. Current actor/membership precedes replay. Never reconstruct old review facts from mutable content.
- UI strings externalized; native controls, responsive light/dark, focus, loading/empty/error/conflict states and full private subtree denial.

## Review focus

- A week crossing Dec/Jan must show both relevant annual/quarter directions, with no ISO week-year confusion.
- Adding/removing/moving/editing a task/event/priority/contribution between review preview/apply must conflict even if plan version alone did not change.
- New linked references cannot point across workspaces; snapshot JSON only contains server-authorized projections.
- Replayed review requests after response loss must not create another revision; changed payload reuse conflicts.
- Old-week responses must not navigate back or replace a new week's draft. Removed members lose all labels/history/forms, including direct resource reads.

### Task 1: Week contracts and objective conflict projection

Files: contracts/weekly.ts+test, database/weekly-projection.ts+test, exports, ADR0014.
Interfaces: weekDate Monday-only; weekRange(date)->{from,toExclusive,lastDate}; normalizeWeek(date)->Monday with explicit supported-boundary validation; weeklyPlanInput{expectedVersion:nonnegative,reflection,focus,recovery,priorities:[{id,title,why,areaId,roleId,valueId,goalId}]} max 7 uniqueIDs. Persisted DTO includes planId/workspaceId/weekStart/version and resolved link labels. Calendar overlap projection consumes stored timed intervals plus authoritative selected-week interval segments and returns total pair count plus first 50 deterministic pairs of event IDs with their clipped overlap segments. Touching endpoints do not overlap; all-day and archived entries are ignored. A pair overlapping only outside the selected civil week does not count, even across a midnight rollback.

- [x] RED literal2026-12-28..2027-01-03 and2028-02-28..Mar5, invalid weekday/range, duplicate8 priorities, invalid references, adjacent/overlapping/nested timed intervals and all-day nonblocking. Expected: missing modules.
- [x] GREEN Gregorian week boundaries and typed DTOs; reuse stored server-resolved event instants rather than browser timezone conversion.
- [x] Run unit/type/lint and commit.

### Task 2: Authorized weekly plan and individual contributions

Files: additive0014_weekly_planning.sql+journal; database/weekly.ts and transaction projection helpers; APIweekly-routes.ts, integrationtests. Characterize calendar reads before extracting readCalendarProjection(c,w,range,instant) for coherent weekly reads.
Tables: weekly_plans UUIDid/workspace/week_start Monday/notes/version, unique(workspace,week_start),unique(workspace,id); weekly_priorities(workspace,plan,id,position0..6,title,why,area/role/value/goal IDs) with composite plan/content FKs and DEFERRABLE INITIALLY DEFERRED unique plan position; weekly_contributions(workspace,plan,author,recorded_name,body,version) own author INSERT/UPDATE. Same-workspace direct-role guards validate typed compass kinds/current new references. No runtime moving ownership or changing IDs; priority edits use a transactional ID-based diff under plan version, preserving retained rows/historical links and deleting only removed priorities.
APIs: GET /api/workspaces/:id/weekly/context ->asOf/timeZone/currentWeek; GET /weekly/:week ->plan|null,priorities,contributions,scheduledTasks/events/milestones,compassChoices,goals,directionPlans(for1or2calendar years),overlaps. POST /weekly/:week ->plan input (version0 creates, existing stale conflicts), POST /weekly/:week/contribution ->{body,expectedVersion}. Reads/edits need currentworkspace; contributions cannot edit anotherauthor. Bound schedule as existingcalendar1000 events/tasks; failclosed overcap.

- [x] RED realPG personal/group CRUD, no-plan empty week, previous/next isolation, yearboundary direction, current/historical links, contribution ownership, rawRLS/FK/type guards, held-lock stale write and member-removal races.
- [x] RED13→14upgrade preserves existing recurrence templates/requests/occurrences/tasks/events/goals, seeding old schema directly.
- [x] GREEN migration, validated reads/writes, coherent locked projection; DTO dates/times remain server-authoritative.
- [x] Run complete PG/unit/type/lint/build and commit; persistent migration remains unapplied pending review.

### Task 3: Immutable weekly review preview/apply

Files: same migration(before persistent apply) weekly_reviews and weekly_review_requests; contracts/review DTOs; database/weekly-reviews.ts; APIroutes+tests.
Snapshot: weekly plan/priorities with recorded labels, same-workspace direction/goals, current contributions, scheduled task/event/milestone facts, asOf/timeZone, conclusion/nextSteps. SchemaVersion 1, monotonic revision perplan, author/name/recordedAt. Runtime SELECT+scopedINSERT only, noUPDATE/DELETE. Review requires an existing week whose start<=asOf, permits current/previous week and later explicit revisions.
Interfaces: POST /weekly/:week/review-preview {conclusion,nextSteps} ->snapshot summary plus expectedContext. expectedContext includes asOf/zone/current author name, plan/priorities version, compass labels' versions, annualplan IDs/versions, relevant goal IDs/versions and computed progress, contributions IDs/versions, current schedule resource IDs/versions and resolved interval projection. Bound vector to read caps rather than requiring multi-megabyte client snapshot echo. POST /weekly/:week/reviews {requestId,conclusion,nextSteps,expectedContext}; recompute under lock, compare before anyINSERT, membership beforededupe. GET history returns stored snapshots, not fresh reconstruction. Request payload canonical JSON immutable; identicalreplayreturnsstoredreview, differentreuse409.

- [x] RED immutable historical state after live edits, child updates/add/remove/move and contribution changes conflict, versionvector mismatch under held lock, concurrent identical retries one revision, raw role cannot rewrite snapshots, removed/foreign member denials.
- [x] GREEN atomic snapshot/replay, explicit current-week/no-future-review validation.
- [x] Run complete PG/unit/type/lint/build and commit.

### Task 4: Full weekly planning journey

Files: web/weekly/{page,forms,review,messages,styles}; protectedroute /workspaces/:id/week/:week?; returnPath,workspace/overview links; e2e/weekly.spec.ts.
UI: current/previous/next week, datechoice normalized toMonday, previousreflection, focus/recovery, up to 7 independently editable priorities/reasons with optionalcontext links, annual/quarterdirection, same-workspace schedule and objectiveconflictlist, realcalendar week/tasklinks, personalcontribution, reviewpreview/confirm/history. No full-calendar requirement, no pressure. Stable editorinstances, native pending disable/cancel focus, clear target/week in confirmation. Retain valid drafts during revalidation; unavailable new choices require correction. Scope-owned confirmed mutations reconcile same-scope outcome even ifeditorclosed, and never fetch an exitedscope. Stable requestID across unchanged retries/re-preview.

- [x] RED builtbrowser personal emptyplan→priorities/recovery→schedulelinks→contribution→review/history, groupcollaboration/authorownership, yearboundary, stalechildpreview/reload, delayed oldweek/newdraft, anonymousreturn, private/revoked access.
- [x] GREEN complete native journey and externalized error states.
- [x] Verify desktop/mobile/light/dark/axe/keyboard/visual screenshots in info.outputPath, fullapp/catalog/staticbuild; record results and commit.

### Task 5: Single review and delivery

- [x] One fresh whole-branch read-only independent review; gradecompletefeedback, oneCritical/ImportantRED→GREENfixpass and greenfullsuite; ledgerMinors andeverydeclinedruling.
- [x] Verify lockedinstall/types/lint/format/appcatalogbuild/unit/PG/appbrowser/catalog/infra/synth; applyreviewed0014locally and actualauthenticatedweekly flow throughfrontendproxy.
- [ ] Update existingdraftPR/push, both exactHEADCIgreen. Preserveallrulings/deferreditems and deleteonlycompletedplan scratch. Continue6.3 opt-in in-app reminders/retryablelocalworker; noexternal delivery orpaidAWS resources withoutconcreteauthorization.
