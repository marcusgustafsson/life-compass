# Recurring tasks and calendar events — epic 6.2 continuation

Date:2026-12-21. Agent-selected design under the user's continuous local-roadmap authorization. No cloud resources, background notifications or external calendar connections.

## Approach

Use finite, eagerly materialized series: each occurrence is a real existing task/event, created atomically with a series and occurrence ledger. A stable mutation request UUID provides transactional retry deduplication; it is an ordinary identifier, not an authorization token. A required inclusive end date keeps the user's commitment visible and removes the need for a background scheduler. Virtual read-time events would require a parallel editing/identity model; rolling background generation would add unneeded infrastructure and eventual-consistency behavior. Finite series cap each generated interval at 366 civil dates and 366 occurrences. Daily, weekly (same weekday as anchor), and monthly (same numbered date, skipping nonexistent dates) support positive interval 1–12. Explain missing monthly dates in preview. A skipped item carries an ISO-shaped attempted date string (which may be nonexistent, such as2027-02-31) and a reason; it is not misrepresented as a valid calendar date. Only candidates no later than the inclusive until boundary are considered.

A dedicated Återkommande page is linked from the workspace. It lists series and creates task/event series using native template controls followed by cadence and a preview. Template inputs are explicit DTOs. The task template contains title, description, planned/due date, priority, optional current assignee/area/goal/milestone/project and checklist text entries; status, parent task and completed flags are not template inputs. Checklist template entries are single-line strings, each at most200 characters, at most30 entries. Event templates use the existing event input shape. Shared design-system fields are reused, while template editors deliberately treat every assignment/reference as new rather than inheriting saved-item historical-link exemptions. A task needs a planned date; future instances reset completion/checklist state. A timed event keeps its local wall-clock start in its named time zone and elapsed duration. The final preview lists generated dates and skipped dates, and requires an explicit create action. An empty preview can explain skipped times, but applying a non-stop generation with zero actual occurrences is rejected. Apply recomputes and compares the preview, including resolved instants; a changed time-zone database cannot silently alter a previously shown series. Series and occurrences remain entirely workspace-owned; participation does not grant private access.

## Dates and DST

The template's plannedDate/all-day start/local start date is the cadence anchor. Required until >=anchor, at most366 inclusive dates, supported dates1900..2200. Creation starts on or after server workspace-zone today. Monthly expansion uses the original numbered day rather than successively clamping. All-day spans keep the seed's civil duration. Timed expansion reuses calendar resolution. Nonexistent times are skipped and explicitly listed in preview. An overlap requires explicit earlier/later; reject leaves preview blocked until chosen. These choices do not rewrite stored one-off appointments. Due-date offsets and checklist text are copied per task, with new checklist IDs and reset completion; no goal progress is inferred.

## History and edits

Ordinary task/event edits affect only that occurrence. The occurrence link records its original scheduled date and creation version; a version change marks a deliberate exception. Completed tasks, edited/cancelled occurrences and all dates through today are preserved (timed events use their workspace display date and also preserve any already-started instant, even when the source-zone date differs) when changing a series. A future change chooses a cutover date no earlier than tomorrow, previews which untouched future occurrences will be cancelled and which explicit exceptions remain, then creates a new generation for the chosen cadence/template. Existing exceptions occupy their original scheduled date even if manually moved, preventing accidental recreation of the original slot. An explicit stop cancels only untouched future instances; restoring/replanning exceptions remains possible in the normal editors. Changing series cadence never edits history or erases checklist completion.

The series has optimistic versioning. Preview includes the relevant expected child-version vector; apply rechecks it and current membership under the workspace lock before any writes. A concurrent occurrence edit or membership change causes a refreshable conflict or validation error, not silent replacement. No cryptographic preview token is needed. All changes and created instances commit in one transaction.

## Persistence and APIs

Add a forced-RLS recurrence_series table containing stable ID/workspace/kind, an explicit JSON template plus typed cadence/start/until columns, active generation, optimistic version and optional stop date. recurrence_occurrences links series/generation/original date to exactly one same-workspace task/event via composite foreign keys, records initial child version and withdrawal state. A third forced-RLS recurrence_requests table stores immutable canonical mutation input and the resulting series reference under a unique(workspace,requestId) key. Authorization is checked before replay lookup; identical retries return the existing result and mismatched reuse conflicts. Unique child references prevent belonging to multiple series; generation/date uniqueness prevents duplicate materialization. Runtime cannot move/delete history; only explicit series metadata and withdrawal columns are mutable. Generated tasks/events use the same validated transaction-level writers as normal single-item requests. Extract those writers with characterization coverage, preserving ordinary APIs.

A series preview is read-only and bounded to the requested finite interval; apply never relies on cached authorization. Scoped GET list/detail, POST preview/create and POST preview-change/apply-change/stop use server authentication, normal CSRF and optimistic versions. Calendar/task DTOs expose an optional own-workspace series link; read projections still use stored occurrences and their current status. No unbounded expansion on a calendar read.

## Acceptance

- Daily/weekly/monthly occurrences, leap-year/month-end skips, supported range/cap and task due-offset/checklist resets have deterministic tests.
- Stockholm gaps/overlaps and non-hour zones preserve local cadence, explicit skipped dates and UTC elapsed duration.
- Atomic creation and optimistic changes preserve previous content on failure and generate no duplicates on a retried stale request.
- Current members can collaborate; private/foreign templates/IDs/children are denied at API and direct restricted-role DB boundaries.
- Completed, edited, cancelled and past occurrences survive cadence changes. A child edit during preview makes apply fail visibly.
- Full native browser creation/preview/confirmation, individual exception, future change/stop, conflict recovery, revocation and delayed-response privacy flows work on desktop/mobile and in both themes.
- Additive migration upgrade preserves all existing events/tasks and existing suites remain green. Independent review precedes local migration and draft-PR delivery.

## Limits

Finite series require deliberate extension; no infinite recurrence, arbitrary RRULE, multi-weekday selection, jobs/reminders, ICS or external sync. Those limits are visible in the product. Weekly planning/reminders remains6.3. Hosted release gates remain unchanged.
