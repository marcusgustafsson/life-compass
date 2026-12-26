# ADR 0039 · Relationship and guided reflections

2026-12-23. Local phase 4 decision. Extends [guided sessions](0028-guided-compass-exercises.md), [everyday exercises](0029-everyday-exercises.md), [deliberate actions](0034-wheel-next-step.md) and [directed copies](0038-directed-life-wheels.md).

## One history per workspace

Reuse the exercise API, partial unique draft index, optimistic edits, workspace lock and immutable completions. A definition version fixes the order and meaning of each question. Keep it separate from the edit counter. The original seven exercises retain their own fields, introduction, label-only or mission/aspiration publication rules and positional answers. Treat their unversioned documents as the original format. No backfill.

For the six additional definitions store version 1 and stable question keys in each entry's title slot. Render those keys through Swedish prompts. Optional ratings accept integers 1 through 10. A blank rating is absent. The relationship definition also has separate fixed positions for appreciation, wishes and time together. Preserve gaps. Reject an unknown version, reordered dimensions or an empty completion. Partial answers can be saved using **Spara och pausa**. New definitions with changed semantics must get a new version while retaining renderers for older sessions.

An individual and a group write separate records. The group editor starts empty unless resuming its own draft. Require an explicit acknowledgement naming the group in this UI before saving. Group draft and history access follows full current membership, including later members. A personal workspace is always restricted to its owner. No group view derives a response from private answers.

## Optional conversation

The new definitions have no whole-group publishing path. A completed personal result can be projected to one named current member of a selected group. Select a rating, words or both per question. Appreciation, wishes and time can each be selected. Closing reflection and next action stay private. The server verifies both parties and the previewed names, reads the immutable source and independently projects the selected keys. It accepts no answer content in the share request. An ineligible session or a missing selected value fails closed. Legacy publication rejects the new kinds and unexpected recipient fields.

Migration 0030 expands the session constraint and adds an immutable directed table. Both membership references cascade on removal. Forced RLS restricts reads to the two parties and deletion to the author. No update privilege, source ID, grant to administrators or new database function. A group-scoped read returns directed copies involving the viewer in this group. A personal read returns only the viewer's sent copies. The ordinary exercise list never includes direct disclosures. Keep the two kinds of publication separate so earlier group readers cannot gain access.

Only open the direct read on demand. Revalidate on focus, reconnect and every 15 seconds while visible. Hide the data during revalidation or failure. Refresh manually to check immediately. Revocation affects all subsequent server reads. Previously seen information cannot be recalled. Suspended tabs may delay refresh. A recipient can read a one-way disclosure. The comparison pairs reciprocal copies within one group and definition version. Distinguish the two marker shapes and show an equivalent table with gaps. No average, ranking, inferred relationship quality or automated message.

## Decisions and recovery

A completed exercise may suggest a small step. Reuse the confirmed task, goal or weekly priority action in the same workspace. Only the edited title is copied. A later revocation never removes a jointly written decision or its independent planning item. The calendar link opens the workspace calendar for manual scheduling. Review earlier decisions through completion history and the previous step prompt.

Deploy the schema before accepting new kinds. Retain the expanded constraints and data during recovery and use a forward fix once new sessions exist. Earlier clients cannot interpret new kinds. Keep the existing identity model for this local review. Membership is not age verification or a mutual partner connection. Revisit explicit pairing, duplicate names, retention, history pagination and recovery after withdrawal before a hosted release. No additional AWS services.
