# ADR 0027 · Shared Life Wheel comparison

Accepted on 2026-12-22 for WHEEL-02. Extends [ADR 0009](0009-core-planning-and-selected-copies.md) and [ADR 0026](0026-life-wheel-dimensions.md).

## Publication and audience

Use the existing read-only group copy as the unit of consent. The owner selects a destination, a public-facing title and one or more fields for each chosen area. The preview includes the author, assessment date, destination, selected area names and projected fields. Clearing an area clears its field selection. No rating implies consent to a note. Existing clients can still submit a uniform field list for all chosen areas. Reject duplicate areas, duplicate fields, unknown fields and combined formats.

The server projects the allow-listed keys from the authorized immutable assessment under the existing group membership checks. The group receives neither the original title nor source IDs. The existing JSON entries support the expanded selection without a database migration. Previous copies remain as published. Every current group member can read an active copy, including people who join later. A person choosing a partner in the interface does not narrow that audience. Use a separate group of two for a private pair.

## Comparison

Group views request group copies only. Identify people by author ID. Limit history to the selected author, ordered by assessment date and then publication time. A two-person comparison requires a copy from each person in the same group. The collaborative wheel is a separate group assessment whose entries members supply themselves.

Area names convey no identity across copies. Match two positions only after an explicit one-to-one choice. Positions stay stable within immutable copies. Keep choices in the mounted view and discard them on copy change, access loss or navigation. This avoids publishing stable private identifiers or storing a relationship between two people's records. Unpaired positions remain visible in the controls. The table covers every pair. The radar supports 3–12 pairs, leaves missing values blank and closes only complete series.

Conversation starters use only disclosed values. Both importance ratings at least 8 suggest shared importance. An absolute difference of at least 3 in importance suggests different priorities. Importance at least 3 above satisfaction for either person suggests an opportunity for support. These are editorial defaults for questions. There is no combined score or recommendation to align ratings.

## Revocation

Scope the query to actor and group. Recheck on manual refresh, reconnect and every 15 seconds while the view is active. Hide the data during revalidation while reserving layout space. Remove results on error or access denial. Revoking removes the published copy from subsequent reads. Existing screens depend on a successful new read or a failed access check to detect a change. Previously read information cannot be recalled.
