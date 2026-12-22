# ADR 0028 · Guided compass exercises

Accepted on 2026-12-22 for EXERCISES-01. Extends [ADR 0025](0025-canonical-missions.md) and follows the selected copy approach in [ADR 0027](0027-shared-wheel-comparison.md).

## Scope

Mission, values and life roles use three steps in the Life Compass. Each offers optional questions, a result and a reflection with a possible next action. The same small editor handles personal and group wording. Values and roles support up to twelve choices including custom labels. The stored mission answers use fixed question positions. Preserve their order and introduce a new schema version before changing their meaning.

## Drafts and completions

Migration 0024 adds exercise sessions and publications. The workspace owns the session. Everyone in a group can see and edit that group's saved drafts and see its completed history, including later members. Personal answers stay in the personal workspace. The editor keeps unsaved changes in memory. Users explicitly save a draft with **Spara och pausa**. There is one draft per exercise per workspace. A partial unique index, a workspace write lock and version checks protect concurrent saves. A stale editor preserves its text and offers an explicit reload.

Completing creates a finished session or closes a draft. Forced RLS restricts reads and writes to the authorized workspace. The runtime cannot change completed sessions, reassign a session to a different workspace or delete history. A new exercise leaves previous sessions intact. The UI loads workspace history in full when exercises open. Revisit pagination before high-volume use.

## Transfer to the compass

Finishing has no implicit effect on compass records or planning. A separate action uses the ordinary compass API and versioned mission history. Replacing an active mission requires confirmation of its current version and preserves its other fields. For values and roles, explicitly add one item at a time. Meaning becomes the description, role identity becomes the desired state, and the behavior or small action becomes the principle. Existing active labels are left alone by the UI. Personal notes, current experience and progress stay in the exercise.

## Publication

Only the personal owner can select a completed result to publish. The preview lists the author, destination, exercise kind and exact selected results. The server reads an immutable session and projects selected positions into a separate copy. A mission includes its title and statement. Values and roles include names alone. No source IDs, questions, private descriptions, rankings, reflections or next actions enter the copy.

All members of the selected group can read active copies. Group values discussions show published labels alongside the independent group draft. Revoking removes a copy from subsequent reads. Group lists and editors recheck access every 15 seconds while active and on reconnect. A manual refresh is also available on the group list. An author may manage their own copies from the personal workspace after leaving. Reading a copy confers no rights to the source. Previously seen information or text manually entered into a group exercise cannot be recalled.

## Upgrade and recovery

The migration is additive. Existing compass and assessment records require no transformation. In case of an application rollback keep both tables and the migration journal intact. Use the reviewed restore procedure for database recovery. The application role has no schema administration privileges.
