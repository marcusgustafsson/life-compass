# 0049 — Household responsibilities in a local prototype

Accepted for UX evaluation on 2026-12-26. See the [walkthrough](../demo-data.md#try-household-responsibilities).

## Decision

Use one fictional household and two switchable viewpoints. Bundle a standalone React entry with the local beta. It runs in memory and needs no session, service, browser storage, new chart library or infrastructure. The regular production entry has no route to this experiment. A real household contains sensitive information about several people and a role switcher cannot enforce privacy.

Keep the ongoing agreement separate from individual occurrences. An area can have an owner who notices and follows up, a planner and a doer. Assigning one person fills all three by default. Allow each role to be shared, rotating, undecided or irrelevant. A calendar change affects only that occurrence. The guide stages current and desired roles until confirmation.

Count each relevant role once per area. Display estimated execution time separately, including a list of missing estimates. Keep shared and rotating assignments separate from each person's totals. Self-reported load has its own scale and sharing permissions. A high visible answer may prompt a discussion. It never changes an assignment.

## Consequences

Reloading discards edits. Both personas are available in the same tab. No real personal information belongs here. Historical fixtures stay fixed while the current week changes. Rotation describes an agreement only. Links to long-term direction and planning use example data.

Before a live release, require workspace-scoped storage, validated current membership and server-side authorization for every read and write. Private answers need a personal boundary with explicit, revocable per-field grants and a specified recipient. Test for leaks in trends, derived suggestions, exports and caches. Store historical agreements transactionally, resolve concurrent edits and decide how rotation relates to existing recurring chores. Reuse existing calendar and review records only after explicit confirmation.
