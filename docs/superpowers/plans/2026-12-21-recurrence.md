# Recurring tasks and events implementation plan

> **For agentic workers:** Use executing-plans inline with TDD and one independent final review.

**Goal:** Deliver finite recurring task/event series, individual exceptions and explicit future-only cadence changes without rewriting history.
**Architecture:** Materialize bounded occurrences into existing task/event tables under the same workspace lock. A series/occurrence ledger preserves lineage and optimistic preview/apply contracts. Reuse transaction-level validators/writers rather than a second task/event model.
**Tech Stack:** Existing TypeScript/React/Query/Router/Fastify/Zod/PostgreSQL/CSS Modules and server Temporal polyfill. No new dependency or worker.
**Spec:** docs/superpowers/specs/2026-12-21-recurrence-design.md

## Global constraints

- Begin after calendar reviewed fixes and both exact-HEAD CI runs pass. Existing worktree/branch/draft PR retained; no merge/cloud/external integration.
- Native Swedish UI, no automatic infinite schedules, required inclusive until date, at most366 inclusive civil dates/occurrences per new generation. Daily/weekly/monthly, interval1–12. Supported dates1900..2200; spans/due offsets must remain representable.
- Current workspace authorization, forced RLS, same-workspace composite FKs, workspace lock, restricted runtime role. Participant/assignee choices never grant private access. All materialization and withdrawals atomic.
- Creation on/after server-zone today; future changes/stop cutover no earlier than tomorrow. Preserve completed tasks, edited/cancelled exceptions and all occurrences through today, based on workspace display date for timed events; already-started instants are always preserved. Compare child-version preview vectors on apply.
- Response DTO timezone validation is structural; displayed local times/offsets come from server. Monthly nonexistent dates and timed gaps are explicit preview skips; ambiguous local times require earlier/later.
- A mutation request UUID is stable across retry. Duplicate create/apply with same canonical input returns prior result; reuse with different content conflicts. UUIDs are ordinary request identifiers, not authentication tokens.

## Review focus

- A task/event edited between preview and apply must survive with a visible conflict rather than become a stale cancellation.
- Moved/cancelled exceptions reserve their original scheduled date, preventing recreated duplicate occurrences after cadence changes.
- Monthly31/leap dates and half-hour/midnight DST transitions must retain cadence and explicit skip counts.
- Repeated requests after response loss must not duplicate a series or its generated children, even after later edits.
- Removed assignment/member/archived-link choices retained in drafts cannot authorize new future occurrences; permission denial clears the entire private page.

### Task 1: Finite recurrence contracts and pure expansion

Files: new contracts/recurrence.ts+test and database/recurrence-dates.ts+test; package exports; ADR0013.
Interfaces: rule {frequency:'daily'|'weekly'|'monthly',interval:integer1..12,until:CalendarDate}; input discriminated kind task/event, template TaskTemplate{title,description,plannedDate:CalendarDate,dueDate:CalendarDate|null,priority,assigneeId,areaId,goalId,milestoneId,projectId,checklist:string[0..30]} or EventInput. Checklist strings are single-line,1..200 characters. Persistence supplies planned status/null parent, fresh checklist UUIDs and false done flags. Pure expansion retains checklist text entries. Template anchor is plannedDate/startDate/localStart date. expandSeries(input) -> {occurrences:[{date,template,resolvedTime?}],skipped:[{candidate:YYYY-MM-DD-shaped string,reason:'missing_month_day'|'nonexistent_time'}]}; deterministic generation, no DB writes. Preview DTO summarizes date/timing only, not repeated descriptions. Event template response DTOs do not depend on browser Intl zone recognition.

- [x] RED leap-year/month31/weeklyinterval/366 bounds, due-date offset and independent template copies, gap skip/overlap choice and half-hour transition tests; absentmodule expected.
      Literal acceptance fixtures for the RED tests:

| Input                                                      | Expected result                                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Monthly, interval1,2028-01-31 through2028-05-31            | Starts2028-01-31,2028-03-31,2028-05-31; attempted2028-02-31 and2028-04-31 explicitly skipped |
| Daily, interval2,2028-02-28 through2028-03-03, due offset2 | StartsFeb28/Mar1/Mar3; dueMar1/Mar3/Mar5                                                     |
| Weekly, interval2,2027-01-04 through2027-02-02             | Jan4/Jan18/Feb1                                                                              |
| Daily2027-01-01 through2028-01-01                          | 366 occurrences; extending untilJan2 rejected                                                |
| Stockholm02:30 daily2027-03-27 throughMar29                | Mar27starts01:30Z,Mar28gap skipped,Mar29starts00:30Z                                         |
| Stockholm02:30 daily2027-10-30 throughNov1                 | reject blocks overlap; Oct31earlier00:30Z vs later01:30Z                                     |
| LordHowe02:15 daily2027-10-02 throughOct4                  | Oct2startsOct1T15:45Z,Oct3gap skipped,Oct4startsOct3T15:15Z                                  |
| All-dayJan30–Feb2 exclusive,weekly throughFeb6             | Jan30–Feb2 andFeb6–Feb9, keeping three civil dates                                           |
| Task planned2200-12-30,dueDec31,daily untilDec31           | Reject unrepresentable generated due2201-01-01 without partial output                        |

- [x] GREEN bounded Temporal civil expansion anchored at original date; same existing calendar time resolver, explicit skipped records. No cumulative month clamping.
- [x] Verify units/type/lint and commit.

### Task 2: Atomic authorized series creation

Files: migration0013_recurrence.sql+journal; database/recurrence.ts, extracted transaction writers in everyday/calendar; APIrecurrence-routes.ts +recurrence.integration.test.ts; contracts response shapes.
Interfaces: createRecurrenceStore(pool,now).list(actor,w), .get(actor,w,id), .preview(actor,w,input), .create(actor,w,{requestId,input,expectedPreview}). Request root /api/workspaces/:id/recurrence; list/detailGET, preview/createPOST. Series stores current templateJSON plus typed cadence/start/until columns, generation/version/stopdate. A forced-RLS recurrence_requests table stores immutable canonical mutation input and resulting same-workspace series reference, unique(workspace,requestId), for both creation and changes. Authorization precedes deduplication lookup. Occurrence ledger includes workspace,series,generation,scheduledDate, exactlyone task/eventID,baselineVersion,withdrawn. Composite references/unique child and generation-date prevent foreign links/duplicates. Creation preview verifies current references and includes asOf plus generated/skipped timing summary; apply recomputes comparison under lock. Task/event transaction helpers preserve current validations and read directly by ID rather than rescanning all tasks for every generated child.

- [x] Characterize existing task/event writes before extracting same-transaction helpers; current single-item behavior remains green.
- [x] RED API/realPG creation, current references/private denials/rawRLS/FKs, gap skips, stale preview and idempotent retry;366 occurrences retain independent checklist identities.
- [x] RED migration12→13 preservation of old events/participants/tasks/checklists/goals.
- [x] GREEN additive tables, explicit DTOs/routes, single transaction materialization and request deduplication.
- [x] Verify complete PG/unit/type/lint/build and commit; persistent migration remains unapplied pending review.

### Task 3: Future changes and stop with preserved exceptions

Files: database/recurrence.ts+integrationtests, contracts recurrence mutations; task/event projections expose own-workspace seriesId/occurrenceDate where present.
Interfaces: previewChange(actor,w,id,{expectedVersion,from,input|null}) and change(actor,w,id,{requestId,expectedVersion,from,input|null,expectedPreview}). Null input means stop. Preview returns child-version vector (all unwithdrawn relevant rows), wouldCancel IDs, preserved IDs/reasons and generated/skipped dates. Preserve past/currentday, completedtasks and childversion!=baseline. Exceptions reserveoriginaldate. Mark untouched cancelled rows withdrawn and archive/version them; generate replacement rows in a new series generation, versionseries, all under lock. Existing IDs and originaldate links never move. Stored request results make replay idempotent; stale changed input or childvector409. GET ordinary task/event includes optional series provenance, never private references.

- [x] RED completed/edited/cancelled/moved/past preservation, source-zone tomorrow already displayed today, repeated cutovers, stopped/resumed finite generations, explicit snapshot conflicts from held child edits, request retry and removal races.
- [x] GREEN minimal locked change plan and apply; UI-ready preserved/cancelled counts and explicit dates.
- [x] Verify full PG/unit/type/lint/build and commit.

### Task 4: Complete recurrence journey

Files: web/recurrence/{page,forms,messages,styles}.ts(x); native template controls reusing design-system fields and established pending/draft/privacy patterns; protected route/returnPath/workspace/overview links; task/calendar serieslinks; e2e/recurrence.spec.ts.
Interfaces: /workspaces/:id/recurrence?series=UUID optionalvalidatedfilter. Actor/workspace-scoped query keys; create chooses task/event, uses dedicated new-assignment template controls then cadence+preview, separate confirm. Changes use server-zone tomorrow minimum, explain preserved exceptions, never silently changecompletedhistory. On draft mutation invalidatepreview/requestID; pendingcontrols disabled, Cancel/newereditor guarded, abortrequests on scope exit, focus management for preview/editor. Server error messages show DST/invalidreference/stalepreview without clearing draft; realdenial clearsprivate subtree.

- [x] RED builtbrowser taskseries preview/create/completeone/changefuture/stop with preserved checklist history; eventseries DSTskip/overlap and individual exception; stalepreview/newdraft, anonymousreturn, private/group/revocation/delayedresponse boundaries.
- [x] GREEN native Swedish UI with visible finite horizon, generated/skipped dates, exception/cancellation explanations and real calendar/task links.
- [x] Verify desktop/mobilelightdark/axe/keyboard/visuals plus wholeapp/catalog/staticbuild; update docs/roadmap/evidence; commit.

### Task 5: Independent review and delivery

- [x] One wholebranch fresh review, focusnewrecurrence plus inheritedprivacy; gradeall thenoneCritical/ImportantRED→GREENfixpass, ledger minors/declinedrulings.
- [x] Full localtests/static/build/lockedinstall/synth; applyreviewed0013local and verifyactualseriesendpoints. UpdateexistingdraftPR/push and both exactHEADCIgreen.
- [x] Preserve decisions/deferredissues, cleanonlycompletedplanworkspace; continue6.3 weeklyplanning under userauthorization.
