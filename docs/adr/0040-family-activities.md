# ADR 0040 · Shared family life

2026-12-25. Phase 5 local decision. Extends [workspace isolation](0002-workspace-isolation.md), [calendar ownership](0012-internal-calendar-times-and-visibility.md) and [reflection audiences](0039-relationship-reflections.md).

## Audience, retention and deletion

Familjen is a group surface. All current members of that group, including those who join later, can read and change its family details. Removed members lose access on subsequent reads and writes. People with several groups must choose one. The personal landing offers workspace choices and a link to private reflection only. Never copy a personal or directed parenting answer into a group. Only the values answer of the latest completed parenting session authored in the group belongs in the family summary.

A highlight is optional group text, retained until cleared or its family link is removed. Clearing overwrites the live value. Removing the link deletes the family classification, project reference and highlight. Both actions leave the independent calendar event intact. Archiving an event hides it from active planning and the year wheel. The family can still find and remove its associated data under archived activities. Server-side deletion of the event cascades to its link. Backups and information already seen are outside live deletion. Family members should avoid sensitive details and information identifying children. No photos, child profiles or child measures.

Shared vision entries and values use the group's existing Life Compass. Manage or archive them there. The parenting exercise keeps its existing immutable history. Calendar and project records retain their own edit and archive rules. These records are not erased by removing a family link. Confirm retention and erasure requirements before production.

## Design

Keep one event as the source for dates, visibility and title. Attach group-only metadata in the same transaction when creating an event or associate an existing event explicitly. Use composite references, forced RLS, workspace locks and optimistic versions. A live annual projection includes dates, category and title only for that year's active events. It excludes highlights and has no effect on goal progress, milestone counts or historical reviews. No generated annual plan, duplicated appointments or implicit recurrence. A tradition represents an occasion. Use the existing calendar to plan further dates.
