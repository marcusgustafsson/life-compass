# 0051 — Household agreements and weekly disclosures

Accepted for the signed-in app on 2026-12-26. [ADR 0049](0049-household-responsibility-prototype.md) still describes the isolated example.

## Household boundary

Reuse the group workspace lock, authenticated actor, CSRF checks and transaction-local PostgreSQL role. Migration 0037 adds four tables under forced row-level security. The board and its paused review belong to the group. Every current member may change them. A version precondition prevents lost updates. A new household starts with 39 unassigned suggestions and no estimated time. Reject unknown member IDs and stale proposals. Each confirmed change writes an immutable distribution snapshot in the same transaction. Balance compares the current agreement with the last saved revision of up to three prior weeks that had changes.

Shared and rotating work remain separate buckets. Rotation describes an agreement. It does not generate a duty roster. Scheduling uses the calendar event form. The participant can change for one occurrence without changing any standing role. Direction links are prompts for discussion and do not read private goals into the household.

## Personal boundary

Only the author can read the original weekly answer. Its version is independent of the board. An explicit selection copies just those fields into a separate row for one current recipient. Replace or remove that row atomically on every save. The planning endpoint reads only these projections visible to sender or recipient. It never requests private answers. A cleared entry retains its version to reject stale writes. Older saved weeks remain selectable for withdrawal even after leaving the four-week trend. Leaving a household deletes that member's household answers and incoming and outgoing grants through membership foreign keys. These retention rules do not change personal check-ins.

The browser scopes queries by actor and workspace. Sharing is checked again on read. Open planning and balance views refresh periodically. A recipient can retain information already seen. No sensitive fields belong in logs, the URL or notifications.

## Release and recovery

Apply after 0036. Back up, restore a disposable copy and verify preservation before advancing the database. The previous application ignores all four additive tables. Preserve them on rollback. Use the existing host update guard. No new service, scheduled processing or infrastructure is required.
