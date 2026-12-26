# ADR 0038 · Life Wheel audiences

2026-12-23. Local phase 3 decision. Extends [group copies](0027-shared-wheel-comparison.md) and follows the membership boundary in [directed check-ins](0037-directed-check-ins.md).

## Decision

Keep three distinct records. A private assessment retains its own history. A collaborative assessment is independently written in the group workspace. A shared copy is a read-only projection of an existing personal assessment. Publishing never promotes a private assessment into the group workspace. The common projector accepts only the chosen fields of the chosen areas. Titles of those areas, assessment date, public title, author and audience are in the preview. Every note is opt-in. The original title, private source IDs and all unselected fields stay out.

Require an explicit audience in the UI after the destination group is chosen. The existing group path continues to accept its two field selection formats. Strict validation rejects unexpected keys before any projection. In particular a misrouted directed request must fail closed even when the remaining fields form a valid group publication. A separate POST requires both a recipient ID and the expected display name. Check the author and recipient names on the server and require a new preview on conflict. Membership is the current eligibility rule. This does not establish a partner relationship, identity assurance or age.

Store direct snapshots in a separate table to keep the audience invariant of the original group table and all its readers. Both membership references cascade on removal. Losing either membership permanently removes the direct copy. The restricted role has no update permission. Forced row policies allow reads to the current pair only and deletion to the author. Check the workspace in the actor transaction. Personal management returns sent direct copies. The group-scoped direct endpoint returns only the viewer's incoming and outgoing copies in that group. The ordinary group list has no directed rows. A group administrator has no extra access. Unchanged group publications remain visible to later members and revocable after leaving.

## Reading and comparison

The group view starts with group publications. The viewer can open **Mellan två personer**. Scope the cache by viewer, workspace and audience. Revalidate on focus, reconnect and every 15 seconds in the foreground. Hide stale results during refresh or failure. Withdrawal takes effect on the next server read. Browser scheduling can delay removal of already displayed content. Information previously seen may be remembered or recorded.

For comparison, start with the latest incoming copy with a reciprocal disclosure when possible. Offer only the viewer's own copies to the selected author. Keep one-way publications readable in the partner view. Pair dimensions manually per pair of snapshots. Do not infer meaning from similar labels. Show missing fields as gaps. Preserve the existing history and small-step flows. No automatic transfer to shared goals, insights, notifications or reviews.

## Migration and trade-offs

Append migration 0029. No backfill or reclassification of old copies. Take a backup, apply twice and compare populated table counts. Retain the table during rollback. Disable directed writes and keep strict validation on group publishing. Restoring an old backup can reintroduce a withdrawn copy and requires reconciliation before reopening access.

The separate table adds storage for each publication and one independent listing request in personal management. It avoids broader grants, another service or new cloud costs. Review retention, duplicate-name disambiguation, explicit pairing, age safeguards and pagination before production. Unlike a version-bound check-in grant, a wheel copy survives new versions of the original until withdrawal or membership removal.
