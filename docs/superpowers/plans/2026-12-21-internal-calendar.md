# Internal calendar implementation plan

> **For agentic workers:** Use executing-plans inline with TDD and one independent final review.

**Goal:** Deliver an authorized internal calendar with real events, participants and task/milestone projections.
**Architecture:** Add one workspace-owned calendar module to the existing modular monolith; resolve local times on the server and store authoritative instants. Reuse scoped queries, workspace locks and native design-system controls.
**Tech Stack:** Existing TypeScript/React/Query/Router/Fastify/Zod/PostgreSQL/CSS Modules plus server-only @js-temporal/polyfill 0.5.1.
**Spec:** docs/superpowers/specs/2026-12-21-internal-calendar-design.md

## Global constraints

- Begin after epic 6.1 review fixes and both CI runs pass. Retain the implementation worktree, branch and draft PR; user has authorized continuous local roadmap execution.
- Swedish externalized strings, native controls and CSS tokens. Personal/group visibility is workspace-scoped; participants do not grant access or restrict group visibility.
- Forced RLS, restricted runtime role, composite event/participant FK, user FK, optimistic versions, existing workspace lock on writes/coherent views. No moves or runtime DELETE of events.
- Dates 1900-01-01 through 2200-12-31 (exclusive bounds may equal 2201-01-01). All-day spans <=31 dates; timed durations 1–1440 elapsed minutes. Queries [from,to) <=42 dates, max1000 total projected rows, explicit rejection instead of truncation.
- Reject nonexistent times; reject ambiguous local times unless earlier/later explicitly selected. Preserve stored instants on metadata-only edits. Default display is persisted workspace zone.
- Additive migration reviewed before applying to persistent local DB. No recurrence, notifications, ICS/external accounts, cloud costs or merge in this plan. Phase6.2 remains in progress after this slice.

## Review focus

- Timed events crossing midnight/DST/date-line boundaries must appear on every intersected display day with correct instants.
- Metadata edits after timezone data changes must not silently shift an existing appointment.
- Removed participants retain attribution only on existing links; a draft selected before removal cannot silently clear or newly assign them.
- All-day spans remain civil dates independent of display zone; inclusive UI end dates round-trip exclusive persistence bounds.
- Transient revalidation preserves drafts; actual membership loss or actor/workspace changes cancels requests and clears the entire private subtree.

### Task 1: Temporal contracts and resolution

Files: new packages/contracts/src/calendar.ts/calendar.test.ts, packages/database/src/calendar-time.ts/calendar-time.test.ts; package exports/dependency lock; ADR0012.
Interfaces: eventInput common {title<=80,description<=4000,location<=200,category:'activity'|'recovery'|'review'|'other',participantIds:uuid[0..50 unique]} and discriminated temporal union: {kind:'all_day',startDate,endDate} or {kind:'timed',localStart:YYYY-MM-DDTHH:mm,timeZone,durationMinutes,disambiguation:'reject'|'earlier'|'later'}. eventUpdate adds expectedVersion,archived. eventSchema explicit server DTO adds id,workspaceId,participants:[{id,name}],archived,version, timing union with startAt/endAt UTC strings on timed variant. calendarQuery {from,to} ISO dates with bounded ordered range. calendarView {events,tasks,milestones,assignees,timeZone,asOf,from,to}. Use existing Task/Milestone DTOs. resolveEventTime(input,previous?) returns applicable temporal persistence fields; calendarBounds(from,to,zone) resolves day-boundary instants. Export small civil-date helpers only if used by API; browser range helpers stay separate date-only code with tests.

- [x] RED contracts and conversion tests for ordinary Stockholm time, spring gap, fall overlap explicit earlier/later, Lord Howe half-hour transition, date-line/all-day boundaries, bounded ranges, invalid variants and unchanged-time metadata updates. Expect absent module.
- [x] GREEN minimum server conversion using pinned maintained polyfill. Record sources/choice and explicit semantics in ADR0012. Test no writes implied and UTC elapsed duration.
- [x] Verify unit/typecheck/lint and lock installation; commit.

### Task 2: Authorized calendar persistence and API

Files: migration0012_internal_calendar.sql and journal; new database/calendar.ts exports; API/calendar-routes.ts and calendar.integration.test.ts; identity route registration. Extend readTasks/readMilestones with optional date-range filtering only if used and tested.
Interfaces: createCalendarStore(pool).view(actor,w,{from,to}), .save(actor,w,eventInput,id?,expectedVersion?,archived?). Routes GET workspace/calendar/context returns {timeZone,asOf} for server-date navigation; GET workspace/calendar/events/:eventId reloads an authorized event even after a concurrent date move; GET workspace/calendar/view?from&to; POST workspace/calendar/events and /:eventId/edit. Event editing responds with current full DTO. Error codes INVALID_LOCAL_TIME/AMBIGUOUS_LOCAL_TIME/RANGE_TOO_LARGE map to400; auth404/stale409 existing conventions. View includes projected nonarchived dated tasks (plannedDate) and milestones (targetDate), even paused/completed with explicit status. The same bounded events response includes archived rows; the normal calendar hides them, while an explicit “Inställda händelser under vald period” management section enables restoration. Archived rows count toward the 1000 limit. Participants are name snapshots; unchanged departed participants retained, new ones require current workspace membership.

- [x] RED real-PG/API tests for personal/group CRUD and concurrent versions, participant assignment/removal, foreign scope/raw RLS/FKs, temporal validation no partial writes, interval overlap, archive/restore and query cap.
- [x] RED upgrade fixture preserves phase6.1 tasks/goals/templates and their histories through migration0012.
- [x] GREEN constrained tables, explicit DTOs, locked mutations/coherent view and routes. Never alter already applied migrations.
- [x] Verify complete PG suite, units/typecheck/lint/build; commit.

### Task 3: Complete calendar user journey

Files: new web/calendar/{page,forms,views,messages,styles.module.css,dates.test}.ts(x); route/returnPath/WorkspaceFrame/overview links; e2e/calendar.spec.ts; native controls if demonstrably needed with Storybook coverage.
Interfaces: /workspaces/:id/calendar?date=YYYY-MM-DD&view=day|week|month with validated return paths; route defaults date to server asOf/workspacezone. Query keys ['calendar',actor,w,from,to]. Native calendar form maps inclusive all-day end to exclusive stored end. Clear time-zone and overlap-choice explanation plus field-specific server error messages. Management view supports archived events without mixing them into normal calendar. Stable controlled participant selection preserves unavailable drafts. Reuse shared pending/cancel/reopen handling.

- [x] RED built-browser two-member event flow, date/week/month navigation and task/milestone links, same-date all-day round trip, timed DST error recovery, conflict/reopen/archived restore.
- [x] RED private scope and revoked participant/workspace handling, delayed response during workspace change, preserved filtered sign-in return.
- [x] GREEN UI using native semantic lists, date controls and textual categories/participant names with token accents. Day/week/month desktop and mobile layouts; light/dark screenshots, keyboard and axe. Do not copy private details into shared aggregate views.
- [x] Verify all app/catalog suites and static/build checks; update domain/architecture/security/roadmap/evidence; commit.

### Task 4: Review, deliver and continue recurrence

- [ ] One independent whole-branch review focused on this slice and inherited identity/privacy boundaries. Grade all findings first; fix Important/Critical in one RED→GREEN pass; ledger minors and every declined-to-judge decision.
- [ ] Complete local suites, locked installation/build/synth; apply reviewed migration locally, check readiness, update existing draft PR, verify both GitHub runs on exact HEAD.
- [ ] Preserve every ruling/deferred issue and delete only this completed plan scratch. Continue the separate recurrence slice of 6.2 under the existing authorization.
