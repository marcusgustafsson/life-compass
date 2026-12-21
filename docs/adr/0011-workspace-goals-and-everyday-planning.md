# ADR 0011: Workspace goals and everyday planning

Status: accepted after independent review and regression fixes; 260 local tests pass; GitHub delivery checks are linked from the PR.

## Context

Goals must be usable without an annual plan. People also need to capture a small task without first organizing their life into a project. Personal content and group collaboration use the existing workspace boundary; membership in a group never gives access to a member's private tasks.

## Decisions

Extend goal DTOs compatibly with dates, recorded assignees and explicit financial/frequency metrics. Financial amounts are exact decimal strings with an explicit three-letter currency and no conversion. Frequency is a count within an explicit date interval, not a streak or recurrence schedule. Preserve old annual snapshots with absent optional fields.

Append immutable goal events in the same transaction as goal changes. Migration baselines are explicitly labeled and timestamped at migration; earlier history is not fabricated. Milestone changes append derived-state events without pretending to change goal metadata. The history view cancels old scoped requests and refreshes independently of the main view result. Canonical stored UUIDs select derived events. Reads use bounded cursor pages after current authorization.

Tasks and projects are workspace-owned, independently useful resources. Title-only capture produces an inbox task. Full edits retain optimistic versions, historical assignee names and explicit same-workspace links. A parent has at most one level of subtasks; changes serialize under the workspace lock. Completing a parent or checklist does not silently complete another resource or advance a goal.

Keep date-only task planning separate from calendar instants. Persist an IANA workspace time zone, default Europe/Stockholm, and return a server-derived asOf date. Annual plan time zones remain independent. Recurrence, external calendars and notifications remain later roadmap work.

Checklist templates copy fresh stable-ID entries into a task under its expected version. Append within the combined 30-entry maximum; never replace the existing checklist or propagate later template edits into copies. Archived templates cannot be newly applied.

Overview counts are explicit, not aggregate life scores. Open and overdue counts exclude archived, paused and completed tasks. Project progress counts non-archived/non-paused linked tasks, including explicit subtasks, with paused counts separate. No denominator silently changes task status.

Use native controls and shared submitted-editor handling. Freeze submitted editable controls while saving, retaining Cancel and independently reopened drafts. Keep drafted link IDs through revalidation; newly unavailable choices require explicit reselection or clearing. Previously saved historical links can remain unchanged. Requests and caches are scoped by actor/workspace, canceled on identity changes, and hidden during permission revalidation. Actual denied conflict reload resets the workspace boundary. Protected task filters preserve only validated project/goal IDs through sign-in.

## Consequences

Additive migrations preserve existing content. Forced RLS, composite foreign keys and column-scoped grants provide database defense in depth; current membership, active-link and hierarchy rules remain explicit server use cases. Archive preserves attribution and links. Lightweight date-only planning deliberately leaves recurrence and scheduled calendar behavior to the next slice.

Hosted signup, real data, recovery/export/deletion and AWS deployment retain their existing operational release gates. This decision adds no cloud resources or external integrations.
