# ADR 0015: Private in-app reminders

Status: implementation in progress; migration0015 not yet applied to persistent data.

Reminders are explicitly enabled per person and workspace, including group workspaces. Membership does not expose another person's reminders or allow scheduling for them. Turning reminders off cancels the outstanding queue; leaving a group disables that member's preference and cancels their group reminders immediately. Rejoining requires fresh consent.

Store one-shot schedules with the original local time, named zone, UTC offset and absolute instant. The server handles ambiguous/nonexistent times and enforces a future horizon of366 days. Metadata edits preserve the original resolution, even when overdue. Each owner has at most100 active items. Immutable initial payloads and client UUIDs make creation safely replayable after edits. Optimistic versions prevent stale writes.

ForceRLS, column grants, state guards and group→workspace locks protect the database independently of HTTP handlers. Runtime cannot create deliveries or update attempt counters. A separate restricted worker produces an atomic inbox delivery and retries failures without exposing text in logs. The owner-scoped inbox uses50-entry cursor pages and one-way dismissal. A versioned application-only function authorizes manual retries without granting runtime access to attempt counters. No external notification provider or cloud scheduler is introduced.

The implementation plan defines worker/inbox behavior and verification. Final review, additive migration application, actual local CLI-to-inbox verification and both exact-HEAD CI runs remain delivery gates. Hosted scheduling and operational retention/export/deletion remain release work.
