# Security and privacy model

Status: requirements and design; controls have not yet been implemented or verified.

## Authorization matrix

| Actor                     | Own personal workspace | Partner's personal workspace | Shared workspace                | Manage shared members          |
| ------------------------- | ---------------------- | ---------------------------- | ------------------------------- | ------------------------------ |
| Personal owner            | Read/write/admin       | Denied                       | Only with explicit membership   | Only if shared owner           |
| Shared member             | Own only               | Denied                       | Read/write shared content       | Denied                         |
| Shared owner              | Own only               | Denied                       | Read/write/admin shared content | Allowed; preserve a last owner |
| Unrelated or revoked user | Own only               | Denied                       | Denied                          | Denied                         |
| Unauthenticated           | Denied                 | Denied                       | Denied                          | Denied                         |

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
