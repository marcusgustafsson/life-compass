# ADR 0042 · Everyday shortcuts and project context

2026-12-25. Local phase 7 decision for product review. Extends [everyday planning](0011-workspace-goals-and-everyday-planning.md), [calendar times](0012-internal-calendar-times-and-visibility.md), [the weekly overview](0035-weekly-overview.md) and [the conversation-first overview](0036-conversation-first-overview.md).

## One audience for each write

Keep Samlad vy as a read projection. The existing Skapa nytt menu sends check-ins to the signed-in person's own editor, including when opened from a group. Sharing stays in the check-in flow. The task shortcut focuses the existing checklist input with its visible destination and privacy hint. Keep the existing New reflection link.

For a new event, priority, dinner or grocery, the shortcut first asks for a destination whenever the overview contains multiple workspaces. Use the existing selector label with collision handling and an audience hint. A single workspace skips this choice. No write happens on open or selection. Direct use of the food panel preserves its one-group default. The food selector can now switch to personal even alongside a single group. Changing workspace unmounts the old panel and its unfinished drafts. Grocery and meal shortcuts use the existing forms, revisions and server reconciliation.

## Current week and calendar

Keep the overview cache limited to its existing projection. A separate transient editor query loads the authorized week for the selected workspace and the Monday shown on the board. It keeps only the plan or calendar schedule in memory, keyed by actor, workspace, Monday and action. Clear on unmount. Denial triggers access revalidation. Avoid a second server implementation of calendar and weekly commands.

A priority appends to the reviewed plan using its expected version, retaining focus, recovery, reflection, existing priority IDs, order, reasons and links. Validation strips read-only labels. A conflict requires explicit reload with the entered title retained. A stable ID identifies a previously accepted append after a lost response and reload. At seven priorities the editor links to weekly planning. A concurrent last-slot conflict keeps a copyable, unsaved draft and allows another refresh. After a lost response, a reload showing the same ID and title closes the editor, updates the board and restores keyboard focus. A different saved title keeps the new words available to copy. The normal closed overview still shows titles only. Opening a shortcut does not confirm a weekly agreement.

The existing event form uses the destination's civil date, time zone and participant list. A one-day event follows changes to its start. A later inclusive last day stays fixed until the new start passes it. The API still receives an exclusive end. DST resolution remains on the server. Events outside the board's dates are available in the calendar.

## Project storage and upgrade

Migration 0033 adds four non-null text columns with empty defaults and a limit of 4,000 characters each. Keep existing descriptions, outcomes, dates, status, attribution, links and versions unchanged. Use the existing project row, workspace lock, restricted runtime role, forced RLS and expected version. Only extend column update grants for the new fields. Omitted fields on an older client's edit retain stored values. An explicit empty string clears one. Apply the migration before the new API and web client. For rollback, revert clients first and leave the additive columns intact. Keep a database backup before migration.

Purpose and next step appear in the project list. Decisions and notes are project details for everyone with current workspace access, including later members. No notes enter overview statistics or confirmed weekly snapshots. The full task editor opened from the project's filtered task list suggests its active goal, which the person can change or clear. Title-only capture retains its existing filters. Setting a planned date places the same task on the week. No background copy, separate assignment, service, external calendar connection or cloud resource is added.

## Limits

The shortcut queries still transport an authorized weekly view. A narrower read may be useful for large workspaces. Editor drafts are local until saved. The event endpoint has no general idempotency key. After an uncertain network result, check the selected calendar before retrying. A project next step is descriptive text. Use a task to assign or schedule it.
