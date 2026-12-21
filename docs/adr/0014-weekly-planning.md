# ADR 0014: Workspace weeks and immutable weekly reviews

Status: accepted and independently reviewed; migration0014 applied and local user flow verified. GitHub delivery checks are tracked in PR1.

Use a Monday civil date as the weekly key. Complete weeks must fit within1900–2200; date normalization is independent of locale week numbering and calendar-year boundaries. The server owns workspace today and calendar interval conversion.

A weekly plan has optional reflection, focus and recovery notes, and zero to seven independently identified priorities with reasons and optional same-workspace compass/goal links. Typed priority rows and deferred unique positions permit an ID-based reorder without reinserting unchanged historical references. Group members collaborate on the plan while individual contributions remain author-owned.

Reuse ordinary tasks, milestones and calendar events. Report timed-event overlap only within authoritative selected-week interval segments; touching endpoints, archived events, all-day dates and tasks without duration do not imply occupied time. Return the complete pair count and at most fifty deterministic details. This is an objective overlap notice, not an inferred workload or life score.

Explicit weekly review preview/confirmation stores immutable server-built revisions. A bounded context vector includes independent resource versions/presence, resolved intervals, relevant goal progress, workspace date/zone and author name. Stable request UUIDs deduplicate retries after authorization. Prior reviews must survive later edits without reconstruction.

This slice introduces no calendar integration, external notifications or cloud resources. In-app opt-in reminders remain a subsequent slice; phase6.3 is incomplete until both slices are verified.
