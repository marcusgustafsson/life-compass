# ADR 0013: Finite recurring series and preserved occurrences

Status: accepted for the recurrence continuation of epic6.2; final delivery verification is recorded in the implementation log.

## Decision

Materialize each bounded series into ordinary tasks or calendar events in one authorized database transaction. Require an inclusive end date and show a preview before creating or replacing future occurrences. Support daily, weekly and monthly cadence, interval1–12, at most366 inclusive civil dates/occurrences per generation. Monthly missing dates and nonexistent timed appointments are explicit preview skips; clock overlaps require a deliberate earlier/later choice.

Retain stable series identity and a generation/occurrence ledger with same-workspace references and original scheduled dates. Ordinary edits affect only an occurrence. Future-only changes preserve completed tasks, deliberate exceptions and past/current-day content; timed events also preserve already-started instants regardless of source-zone date. Preserve the original slot of a moved/cancelled exception so a cadence change does not recreate it accidentally.

A preview/apply contract compares the current series version, child versions and resolved generated times under the workspace lock. Stable mutation request UUIDs deduplicate retries transactionally. No preview token grants authority: each request authenticates and rechecks workspace membership and referenced resources. Forced RLS and composite foreign keys remain defense in depth.

Use explicit template DTOs and native template controls, reusing design-system fields and established draft/privacy patterns. Every template assignment is a new future assignment; it must not inherit saved-item exemptions for historical departed members or archived references. The server owns local-time resolution/display, as established in ADR0012.

## Alternatives

Read-time virtual events would require a parallel identity/editing model and would make existing task history harder to reuse. Rolling background generation would add scheduler/retry infrastructure before reminders require it. Finite materialization gives each occurrence ordinary editable identity, predictable bounds and a visible commitment horizon.

## Consequences

Users deliberately extend or change finite series. Generations retain past occurrence identity and exceptions rather than rewriting history. A workspace can contain many future tasks, so previews state their count and horizon; no schedule is populated silently. Infinite RRULEs, multiple weekly weekdays, jobs/reminders, ICS and external synchronization remain later capabilities. This decision does not authorize cloud resources or hosted release.

A cadence-aligned continuation preserves the original weekday/numbered monthly date, interval, due-date offset and all-day civil span. Preview shows generated due dates and spans. Empty previews explain protected or skipped slots; apply compares the accepted snapshot before rejecting an unchanged empty non-stop generation. System withdrawals advance a child's baseline version once; subsequent manual edits remain protected even when the child is archived again.

Creation validates resolved workspace dates (today is allowed); future replacements additionally exclude workspace today and already-started instants. A restricted-role template trigger enforces same-workspace active resource links and current assignments on INSERT/template UPDATE, while historical templates survive unrelated membership changes and stop operations.

The workspace owns a confirmed client mutation's lifetime. Closing its editor leaves reconciliation active in that workspace; exiting the workspace aborts its request and continuation. A draft keeps its request UUID across unchanged re-previews. This prevents lost responses from creating duplicate series or leaving a committed result invisible behind a newer draft.
