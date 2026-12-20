# Annual plans, goals, milestones and recorded reviews

## Authority and scope

Continue the user's explicitly authorized roadmap without intermediate approval pauses. Complete phase 5 as the next coherent local MVP journey, using the existing isolated branch/PR and stack. Phase 4's independent review and both CI runs must pass before implementation starts. No new dependencies, cloud resources, external messages or integrations.

## Plans and goals

A plan is unique per workspace/year (1900–2200), with vision, theme, priorities, more/less space and four quarterly theme/priority sections. Use free text for qualitative priorities, not forced measurable tasks. Persist an IANA time zone, default Europe/Stockholm, validated by the server. A native year control changes the URL `/workspaces/:id/year/:year`; invalid years do not silently fall back. Duplicate creation returns a conflict with recovery to the existing plan. Optimistic versions prevent lost edits. Workspace/year changes discard scoped drafts; transient permission checks preserve them hidden/inert.

Foundational goals are workspace-owned and linkable to multiple annual plans through same-workspace references. Types: qualitative, numeric and milestone. Common fields: title, description, motivation, optional area, status and version/archive state. Qualitative goals show narrative/status only. Numeric goals use baseline/current/target decimal strings (numeric(16,3), no monetary semantics), a unit, and a distinct target from baseline. Progress supports increasing/decreasing targets and clamps to 0–100; display current/target and unit alongside the percentage. Milestone goals derive eligible/completed counts from all linked non-archived milestones across years, explicitly labeled; paused milestones are excluded and shown separately. No mixed-metric aggregate. New links require active same-workspace goals/areas; archive preserves existing links and historical context.

All relevant plan, goal and milestone edits use the content workspace lock. They increment the resource version and affected annual-plan versions, including every linked plan when a reusable goal changes. Creates/updates cannot move resources across workspaces. Guided planning prompts help turn reflection into editable vision/priorities rather than a separate questionnaire record.

## Milestones and views

A milestone belongs to one annual plan and has title, description, success definition, required target date within the plan's year, optional same-workspace goal/area, optional active workspace assignee, status and version/archive state. A null assignee means shared ownership. Statuses: planned, in_progress, needs_attention, completed, paused. Completion sets a server timestamp; reopening clears the current completion time. Store the assignee name at assignment so departed members remain historical attribution without retaining access. New assignments require current membership (personal owner for personal plans).

Overdue is derived from target date and one server-side current date in the plan's persisted time zone, excluding completed/paused/archived milestones. Progress is completed / non-paused, non-archived milestones; report paused count separately and show no percentage for zero eligible. Quarter/month grouping uses explicit target dates. These are planning indicators, not a judgment of the year.

Provide a real interactive twelve-month wheel using native month buttons, plus a chronological timeline and selected-month details over the same records. The wheel is a navigation view, not a second data model. Buttons remain keyboard-operable in chronological DOM order and have full month/count labels; the timeline is an equivalent alternative. Year overview shows vision, quarterly direction, goals, milestones requiring attention and last recorded review. Calendar/project/task integrations remain their own later modules; no empty fake widgets.

## Reviews and contributions

Review periods are explicit monthly (1–12), quarterly (1–4) or annual, all inside the plan year; recording time is separate. A Q1 review recorded in April captures the state actually recorded in April for Q1. Never imply reconstructed March 31 state.

Each actor can save/update their own versioned contribution for a plan/period. Group members may read contributions but not overwrite others. Contribution edits also bump the plan version. Recording a review requires the current expected plan version and captures the plan, linked goal state, milestones, current contributions, conclusion and next steps in one transaction under the workspace lock. Store schemaVersion=1, explicit period bounds, recorded-at time and author attribution in an immutable snapshot. The runtime cannot update/delete recorded reviews. Corrections create the next revision of that period under the same lock, preserving earlier versions. Subsequent plan/goal/milestone/contribution edits cannot alter any recorded revision.

History offers selection/comparison of recorded reviews with recorded/period dates clearly separated. It must remain usable with no numeric goals or milestones. Group review content stays separate from personal plans and reflections.

## Authorization, UI and delivery

Every table has forced RLS and workspace-leading indexes. Composite references cover plan/goal/milestone/area/contribution/review relationships. Current server actor and workspace lock remain mandatory; removed members cannot read, write, assign or capture. Assignee lookup returns only authorized member IDs/names. DTOs never implicitly expose database rows or private workspaces.

Use externalized Swedish messages, existing native controls/SaveForm/Revalidation, actor/workspace/year query keys and AbortSignals. Network failures preserve hidden drafts; actual denial clears them. Conflicts preserve draft and offer an explicit reload. All buttons/links must work. Add no dependencies or speculative tables.

TDD spans numeric/zero/time-zone metrics, real API/RLS/FK/concurrency/upgrade cases and a two-account desktop/mobile journey through personal/shared plans, goal/milestone completion, Q1 recorded later, a later edit and unchanged review, year/workspace switching and outsider denial. Include keyboard, axe and visual checks. One independent review, one regression fix pass, full local checks, existing draft PR and both CI runs. This completes the local planning MVP; hosted beta still requires phase 8 operational/export/deletion/recovery gates.
