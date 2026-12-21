# ADR 0015: Private in-app reminders

Status: accepted and independently reviewed; migration0015 applied and verified locally.

Reminders are explicitly enabled per person and workspace, including group workspaces. Membership does not expose another person's reminders or allow scheduling for them. Turning reminders off cancels the outstanding queue; leaving a group disables that member's preference and cancels their group reminders immediately. Rejoining requires fresh consent.

Store one-shot schedules with the original local time, named or fixed-offset zone, UTC offset and absolute instant. The server handles ambiguous/nonexistent times and enforces a future horizon of366 days. Metadata edits preserve the original resolution, even when overdue. Each owner has at most100 active items. Immutable initial payloads and client UUIDs make creation safely replayable after edits. Optimistic versions prevent stale writes.

ForceRLS, column grants, state guards and group→workspace locks protect the database independently of HTTP handlers. Runtime cannot create deliveries or update attempt counters. A separate restricted worker produces an atomic inbox delivery and retries failures without exposing text in logs. The owner-scoped inbox uses50-entry cursor pages and one-way dismissal. A versioned application-only function authorizes manual retries without granting runtime access to attempt counters. No external notification provider or cloud scheduler is introduced.

The implementation plan defines worker/inbox behavior and verification. The final review, additive migration application and actual local CLI-to-inbox verification pass. Both exact-HEAD GitHub CI runs passed; see the implementation log for the delivered commit. Hosted scheduling and operational retention/export/deletion remain release work.

The local CLI rejects connection-string target overrides and audits the worker's role flags, memberships, ownership and effective application privileges at setup and on each tick. Non-callable trigger routines are excluded from EXECUTE checks; table writes and ownership remain forbidden. Idle pool errors produce generic counts and watch mode resumes at its next bounded tick. No raw database errors or account content are logged.

The form freezes the displayed draft zone, disables new creation during preference transitions, and ends stale edits when a reminder becomes noneditable. Native civil-time bounds are conservative across clock rollbacks; the server's instant check is authoritative. Deferred focus restoration is cancelled when the person has chosen another control. Tests reproduce delayed responses and repeated-hour input.
