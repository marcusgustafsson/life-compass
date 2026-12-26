# 0044 · Household drop-off and pickup

Accepted locally on 2026-12-26. Extends [the internal calendar](0012-internal-calendar-times-and-visibility.md) and [weekly planning](0041-weekly-agreements.md).

## Context

Households want to agree who will take each trip, spot gaps and plan several weeks ahead. A trip can be unnecessary, undecided or assigned even when the exact time is unknown. A meeting would require invented duration and a task series would add completion tracking.

## Decision

Use one household plan with two independent slots per civil day. Store the week version in `handoff_weeks` and the selected slots in `handoffs`. Omit undecided slots. An explicit row with no assignee means no trip. For assigned trips the server records the current member's ID and display name. Optional wall times follow the workspace time zone. Collect no child profiles, routes or locations.

GET `/api/workspaces/:id/calendar/handoffs/:week` reads a Monday, the next three weeks and one preceding week for copying, within the supported range. POST replaces one week in a transaction under the workspace lock. Check the expected version even after clearing every slot. On conflict the editor keeps local choices until the user reloads or cancels. Copy only into unfilled cells in the local draft. Saving requires an explicit action.

Every current group member can read and edit. The service validates member IDs and dates. Forced RLS protects both tables and the runtime role can only insert a named assignment for a member of that group. A departing member loses access. Their recorded name remains on the household schedule, marked as a former member. Skip them on copy and require a new decision before resaving their week.

## Consequences

Calendar and weekly views read the same live rows. Historical agreements remain unchanged. No calendar events, tasks, reminders or external calendar writes are generated. Concurrent edits to different days in one week can still conflict. Other devices see changes when they reload or refetch. Multiple simultaneous routes for separate children would need a further product decision.

Apply additive migration 0035 before the API upgrade. For rollback, revert the application and retain both tables. Restore a backup in isolation for recovery checks. Include names, assignment dates and times in the phase 9 retention, export and deletion review.
