# ADR 0043 · Long-term direction and recurring chores

2026-12-25. Local decision for phase 8 and the additional household request. Extends [finite recurring series](0013-finite-recurring-series.md), [life wheel actions](0034-wheel-next-step.md) and [weekly agreements](0041-weekly-agreements.md).

## An idea may stay an idea

A dream belongs to a single personal or group workspace. It has a name, motivation, version, archive flag and optional goal and savings references. A date is optional in the later goal workflow. There is no deadline for a dream. Migration 0034 adds one table, scoped composite keys, forced RLS, a maintenance policy and limited runtime privileges. No existing records are rewritten. The runtime actor and workspace content lock apply to reads and writes. The client supplies a stable ID for a creation attempt. Repeating the original version-one write returns the same row. Other collisions and stale edits conflict.

After confirmation the existing goal writer creates a qualitative goal with the same motivation, appends the normal goal event and links it in one transaction. Two competing confirmations can create only one goal. Existing goals and savings plans may also be linked deliberately. Archived links remain identifiable. New references must be active in the same workspace. Removing a link leaves the target intact. No financial amounts or financial notes are needed by the picker.

## One workspace per draft

A plan can draw from active visions, active dream titles and the latest local wheel action for each active area. The source query ranks assessments before dropping empty steps. No publication table, directed copy, score, private check-in or additional wheel note participates. The family uses its existing compass vision. A choice appends editable text to a named destination with a length check. The user must save the plan. A blank milestone may take a dream title and active goal, then requires its own date and save. These are deliberate copies of local text. Subsequent source edits do not change a saved decision.

The annual page lists actual recurring calendar events. Local date boundaries follow the workspace time zone, with exclusive ends. Edited instances keep their current dates and titles. Withdrawn or archived items disappear. Family-linked events stay in the family view. A recurring task already has a calendar projection and does not become an event.

## History is a read model

Use the stored weekly and annual review snapshots and confirmed group agreements. Select recorded focus, priorities, relevant quarter, agreed needs, time together, conclusions and next steps. Keep revisions and absent values. The only weekly join resolves the immutable week start. Weeks spanning New Year appear in each matching year. Never load current goal states, old grant contents, individual contributions or a live check-in to fill a gap. The comparison covers two records in one year and workspace. The underlying review screens retain the complete authorized detail. Large histories may eventually require pagination.

## One owner, one task per occurrence

Calendar opens a short task series form for its active workspace and selected day, clamped to today for past views. It defaults to the current member, weekly, with an editable end twelve weeks later. Preview the actual dates before confirming. The existing recurrence rules support intervals of 1–12 days, weeks or months across up to 366 civil dates. A missing day of month is skipped. Use the existing change or stop workflow for future occurrences.

The shortcut requires one owner. Ordinary task series still allow an unassigned task. Responsibility conveys no additional access rights. Any current member of the workspace can check or reopen an occurrence using the existing authenticated versioned task update. Re-read the scoped calendar, weekly view and task list after a write or conflict. Preserve checklist state, ownership and occurrence identity. No background job, external calendar, second task table, automatic renewal or new AWS service is involved.

## Deployment and recovery

Apply 0034 before enabling the new API. For application rollback, retain the additive table and data and run the previous application. A destructive restore requires an isolated copy, verification of access, membership and changes since backup, and a separately approved recovery decision. A local restore exercise cannot establish production recovery objectives.
