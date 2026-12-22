# ADR 0025 · One active mission per workspace

Accepted on 2026-12-22 for COMPASS-01. Extends [ADR 0009](0009-core-planning-and-selected-copies.md).

## Context

Compass items already support values, roles, life areas, principles, boundaries, aspirations and mission text. Several mission items could be active at once. The item version prevented stale writes but could not reconstruct previous text. A separate editable mission on each planning page would introduce conflicting sources.

## Decision

Keep the active, unarchived mission in the existing compass. A workspace can have zero or one. Reuse the workspace lock and optimistic item versions on create, edit, conversion and restore. Return a conflict when the active slot is occupied. A partial unique index enforces this independently. The editor keeps an unsaved draft on conflict until explicit reload or cancellation.

Read the current title and description through an authorized workspace projection. Show it in the overview, annual and weekly planning and Life Wheel. Link back to the compass for edits. Never copy text into other editable documents or substitute the current mission into historical reviews.

Migration 0022 adds a snapshot per mission item version with a workspace-bound foreign key. A trigger records each write whose resulting kind is mission, including archive and restore, inside the same transaction. The function runs with a fixed search path and no public execution privilege. The application role has read-only access under forced row-level security. Reclassifying an item away from mission preserves its previous snapshots. Version numbers follow the item and can have gaps after reclassification.

The owner of a personal workspace can see its history. Current members of a collaborative workspace can read its full mission history, including revisions before they joined, and edit its current text. Membership grants no access to a member's private mission. History loads on expansion. Requests and caches are scoped by actor and workspace. A denied history read triggers access revalidation and clears the previous editor.

## Upgrade and limitations

Snapshot each existing mission, keeping its actual version and leaving the unknown timestamp empty. If several are active, archive all candidates with a new version and let the user restore one. The database has no reliable ordering to choose for them. Reapplying the migration runner preserves the existing snapshots. Recovery uses the normal archive controls. Older unavailable revisions cannot be reconstructed.

History is a read-only list, currently loaded in full. Restoring an archived item reactivates its latest text. To reuse a particular historical version, edit the current mission using that text. Access changes become visible on revalidation or a subsequent request. No live subscription, author attribution or automatic draft persistence is introduced.
