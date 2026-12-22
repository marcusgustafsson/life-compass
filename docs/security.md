# Security and privacy model

Status: account sessions, group membership and personal/group workspace isolation are implemented and verified locally. Content authorization through annual planning is verified locally; everyday planning is under final review. Audit, hosted identity and operational controls remain release work. See [ADR 0008](adr/0008-accounts-groups-and-invitations.md).

## Authorization matrix

| Actor                     | Own personal workspace | Other member’s personal workspace | Shared workspace                | Manage shared members                       |
| ------------------------- | ---------------------- | --------------------------------- | ------------------------------- | ------------------------------------------- |
| Personal owner            | Read/write/admin       | Denied                            | Only with explicit membership   | Only if shared owner                        |
| Shared member             | Own only               | Denied                            | Read/write shared content       | Denied                                      |
| Shared owner              | Own only               | Denied                            | Read/write/admin shared content | Allowed; one owner; transfer before leaving |
| Unrelated or revoked user | Own only               | Denied                            | Denied                          | Denied                                      |
| Unauthenticated           | Denied                 | Denied                            | Denied                          | Denied                                      |

Resolve identity from a verified server session. Resolve membership from persisted records, not client claims. Unauthorized resource IDs return a consistent not-found response where appropriate to avoid existence disclosure. Administrative operations need stronger role checks than content edits.

## Database defense in depth

Enable and force RLS on workspace-owned tables as implemented. Separate migration owner from restricted application role; application role is neither superuser, owner nor BYPASSRLS. Set authenticated user context only with transaction-local configuration on the same connection as all queries. Never use session-scoped pooled connection state. Missing context denies access.

Policies validate current membership, including personal ownership, for both USING and WITH CHECK. Membership-policy lookups must avoid recursive policies; any narrowly scoped helper function needs fixed search_path and restricted execution. Test with the real restricted role; tests run as superuser prove nothing about RLS.

## Threats and required checks

- Guessed IDs and changed workspace fields: API and database reject cross-workspace reads, writes and associations.
- Revoked membership and reused connections: no stale authorization, including after rollbacks and concurrent requests.
- Partner privacy: aggregate dashboards, search, shared reviews and calendars omit private content.
- Account switching: cancel old requests, clear cache, ensure earlier responses cannot repopulate current UI.
- Session abuse: established auth libraries, expiry/revocation, CSRF/origin validation, secure cookies, rate limits and log redaction.
- Invitation abuse: verified recipient, short expiry, single use and revocation; no raw invite secrets in logs.
- Public repository/CI: no credentials, personal data or production exports in code/artifacts; untrusted PRs receive no AWS role.
- Files: private buckets, authorization before short-lived download URLs, content/size validation and later malware handling when uploads are introduced.
- AI/calendar: consent scopes, revocation and no private data sent before consent.

## Release operations

Encrypt transport and storage with established platform capabilities. Keep database and files private. Audit membership changes, exports, sharing and destructive operations without storing reflection content in logs. Define retention before enabling these logs.

Verify backups through a restore exercise, not only configuration. Proposed beta recovery targets: RPO 24 hours and RTO 24 hours, to be accepted or changed before provisioning. Set alarms for failed jobs, elevated errors and backup failure.

Provide export and deletion before hosted beta. Document how shared records are retained/transferred, how personal content is erased, and when backups expire. Never promise instant erasure from already-read shared copies.

## Implemented account/group boundary

FORCE RLS protects users, groups, memberships, workspaces and invitations. Runtime reads explicit authorized DTOs and invokes narrow mutation functions; it has no direct mutation grants on these tables. Auth-session persistence is server-only and precedes identity lookup. No API accepts a caller-selected actor. Group members see display names/roles, not other users’ email/profile/private-workspace records. Invitations and personal sharing are distinct capabilities. The read/write content matrix above remains a requirement for future resource modules.

## Implemented planning boundaries

Migrations 0003–0005 force RLS on compass items, assessments/entries and shared copies. The API derives actor identity only from the session. Content mutation locks recheck group membership, and same-workspace composite foreign keys reject foreign area/assessment references. The runtime cannot move compass items between workspaces, update/delete captured history, or append entries after the capture transaction. Separate maintenance credentials remain outside runtime startup permissions.

Sharing reconstructs explicit selected fields from the owner's personal snapshot and checks current group authorization. Copy responses exclude private source IDs/notes unless that text field was selected. A changed author name invalidates the preview. Recipients cannot edit or revoke others' copies. The author-management exception exposes only one's own copies and recorded destination name, including after departure; it does not restore group reads. Revocation deletes the published copy only. See [ADR 0009](adr/0009-core-planning-and-selected-copies.md).

Partner comparison uses only active copies in the selected group. Fields are opted into separately for each area, with the older uniform selection format still supported. A partner picker filters the view inside a group. All current members can read the original publication, including later joiners. Access is checked again on each read. See [ADR 0027](adr/0027-shared-wheel-comparison.md) for revalidation, matching and revocation limits.

## Implemented annual boundaries

Migrations 0006–0008 force RLS on annual plans, goals, plan links, milestones, individual contributions and recorded reviews. Composite references constrain workspace and plan/year; runtime grants cannot move existing resources. New goal/area links require active authorized records. New assignments require an active workspace member; unchanged departed assignments retain attribution but confer no access.

Every plan-affecting API write locks and reauthorizes the workspace before checking versions. Review capture uses the same lock, rejects stale plan versions and records coherent state. Runtime UPDATE/DELETE grants on recorded reviews are absent; contribution UPDATE policy restricts writes to the authenticated author. Authorization still applies to historical reads after group departure. Dashboard summaries omit reflection text. Export/deletion, retention and recovery remain mandatory hosted-beta gates.

## Everyday planning boundaries (reviewed locally)

Migrations 0009–0011 preserve prior content and add immutable goal events, projects/tasks, workspace time-zone settings and checklist templates. Runtime grants prohibit editing goal events and moving resources. Composite resource references and current-member assignment checks apply to task/project links. One-level hierarchy changes and template application serialize under the content lock; expected task versions prevent duplicate/lost checklist updates. Runtime JSON input coercion is disabled: callers must supply the documented types. Protected URL filters are validated and contain no external redirects.

Goal history and everyday summaries require current workspace authorization; group membership exposes no personal history/tasks/templates. New live goal fields remain optional in older immutable annual review snapshots. Hosted export/deletion/retention/recovery gates remain required before real data is accepted.

## Internal calendar boundary

Migration 0012 adds forced-RLS events and recorded participants, a composite workspace/event foreign key, current-member participant INSERT policy and column-scoped event updates. Runtime requests cannot move or delete events. Workspace locks serialize membership-sensitive writes and coherent projections. Unchanged departed participants retain attribution; a new departed/foreign assignment fails. Calendar participants never grant private access or restrict group visibility.

Queries allow at most 42 dates and reject more than 1000 combined projected rows rather than silently truncating. Calendar return URLs validate date and view. Actual authorization loss clears drafts and private views, while temporary refresh errors retain an inert editor until access is rechecked. This internal calendar does not expose a public feed or send data to a calendar provider.

## Assessment access · FOUNDATION-02

| Resource                              | Reader                                                                                              | Writer                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Personal assessment and private notes | Personal owner                                                                                      | Personal owner creates an immutable snapshot                                      |
| Group assessment                      | Current members of that group                                                                       | Members create separate group snapshots                                           |
| Combined workspace summaries          | Actor’s own personal scope and current memberships                                                  | No write target                                                                   |
| Selected copy                         | Current destination members, including later joiners, and the author through their publication list | Author publishes by explicit preview and confirmation. Only the author can revoke |
| Pending invitation                    | No access to group content from the invitation alone                                                | Acceptance requires the specified verified identity                               |

A copy contains its own title, author identity and displayed name, date, destination name, selected area labels and explicitly selected fields. A satisfaction-only copy contains no importance, qualitative text, source IDs, original title or unrelated content. The UI starts with a neutral title. An author may choose a new title. A group assessment is a distinct group record. It is never inferred from member scores.

Removing a member blocks future reads and writes in that workspace. Revocation deletes the published copy and leaves the original and the independent group record unchanged. Revocation cannot retract information already viewed or saved elsewhere. An open recipient screen updates on its next authorized read. No live push channel exists. These rules apply to groups of family or friends, including groups with more than two members. A share targets the group as a whole.

The PostgreSQL-backed planning integration suite exercises direct cross-member read and write denial, separate personal and household snapshots, invitation and membership transitions, score-only projection, outsider denial, revocation and preservation. The overview tests cover actor-scoped membership enumeration and role changes. The planning browser tests cover audience copy, opt-in field selection and confirmation.

## Guided exercise boundaries

Migration 0024 forces RLS on exercise sessions and read-only copies. Saved group drafts are collaborative. Personal draft IDs cannot be used to address a session in a group. Versioned writes check the workspace under lock, and the application role can update only open drafts. The sole publication source is a completed personal exercise. Server-side projection excludes private answers and group recipients have no editing rights. Authors retain management of their published copies after leaving. See [ADR 0028](adr/0028-guided-compass-exercises.md) for field selection and revocation limits.

Migration 0025 adds four exercise kinds under the existing RLS policies. Validate a time entry's assessment, date, area, title and importance against the locked workspace on write. Exercise lists include only area identifiers, names, date and importance from the latest assessment. The optional aspiration picker projects only completed future horizons and short aspirations from the authorized workspace. A personal publication of a new exercise includes selected names and, for a future horizon, its optional aspiration. Hours, ratings, references and detailed answers stay in the original workspace. See [ADR 0029](adr/0029-everyday-exercises.md).
