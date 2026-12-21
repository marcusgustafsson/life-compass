# Internal calendar design — epic 6.2, first vertical slice

Date: 2026-12-21. Agent-selected implementation under the user's continuous roadmap authorization; no design-approval pause. Read with the original brief section 14 and roadmap 6.2. This delivers the internal calendar before recurrence, which follows in a separate plan. No external calendar connection, notifications, ICS or cloud resources.

## Product behavior

A person opens Kalender from any authorized personal/group workspace. Day, week (Monday first) and month views show real internal events, tasks with a planned date and annual milestones. A date navigator changes the selected date and links preserve view/date through login. The workspace's persisted time zone is explicit. Personal content never appears in another workspace's calendar. Participants annotate collaboration and do not narrow visibility within a group; explain this beside the participant controls.

Create/edit/cancel an event with title, description, place, category (activity, recovery, review, other), participants and either an all-day date span or a local date/time plus duration and IANA zone. All-day UI end date is inclusive; storage uses end-exclusive dates. Timed durations are elapsed minutes (1–1440); server resolves instants. Archive cancels an event from the normal calendar; a management list supports restoration. Reopening or archiving a linked task/milestone never mutates the event, and calendar projections never imply task completion.

Day/week/month use native links, buttons, headings and semantic lists. Month uses a seven-column layout only where readable; at mobile sizes use grouped day lists. Distinct category accents and participant names supplement text, never replace it. Each event's source zone and the displayed workspace-zone time are explicit when different. Events spanning midnight appear on each intersecting date with clear start/end times; all-day spans retain their civil dates in every zone. Task and milestone rows are date-only and link to existing editors. No blank fake calendar data.

## Time rules

Use @js-temporal/polyfill 0.5.1 on the server for conversion and calendar arithmetic; do not rely on native Temporal (undefined in the current Node runtime), browser zones or hand-written offset arithmetic. Read current library/TC39 documentation; pin dependency and record the choice in ADR 0012. Contracts use existing IANA validation. An event input carries localStart YYYY-MM-DDTHH:mm, timeZone, durationMinutes, and disambiguation reject|earlier|later. Default reject. Nonexistent local times always return INVALID_LOCAL_TIME with no write; ambiguous times require explicit earlier/later and return AMBIGUOUS_LOCAL_TIME otherwise. Resolved UTC instants are stored with entered local time/zone and reused on unrelated edits. Editing a time explicitly resolves it again. A future timezone database update cannot silently move an existing appointment.

All-day dates use the existing supported planning-year range, with end > start and span <=31 days. Query ranges [from,to) are <=42 dates, interpreted in workspace time zone for timed events. Include intersecting events, using instant overlap for timed events and civil-date overlap for all-day entries; no midnight 24-hour assumptions. Cap results at 1000 items with an explicit range-too-large response rather than silent truncation. The server returns authoritative instant interval lists for each displayed civil day (which may be disjoint during a midnight rollback), so the browser does not repeat timezone conversion or display timed events on skipped dates. No recurrence engine or scheduled job in this slice.

## Data and authorization

Add calendar_events {id,workspace_id,title,description,location,category,kind,start_date,end_date,local_start,time_zone,duration_minutes,start_at,end_at,disambiguation,archived,version}. Type-specific SQL checks require exactly the applicable columns and ordered nonzero ranges. Composite workspace/id uniqueness and forced RLS; runtime column-scoped UPDATE and no DELETE/move privileges. Add calendar_event_participants {workspace_id,event_id,user_id,recorded_name}; a composite event FK and user FK and same RLS. Every write takes the existing workspace lock, validates expected version and same-workspace current participants. Unchanged departed participants retain recorded names; newly assigning a departed/foreign member fails. Participants do not grant personal-workspace access. Removal and archive preserve event identity.

Transport DTOs are explicit, not rows. Events retain entered temporal fields and authoritative stored instants. Timed event DTOs also carry server-calculated display-local endpoints and UTC offsets, independent of browser timezone-data support. Calendar view returns {days:[{date,startAt,endAt,intervals:[{startAt,endAt}]}],events,tasks,milestones,assignees,timeZone,asOf,from,to}; one workspace lock pairs resources/choices with authorization. Query keys include actor/workspace/range. Cancelling requests and actual denials clear private views/drafts; transient refresh hides and retains drafts, including selected participants. Reuse shared SaveForm pending locks/useEditor semantics and stable unavailable-choice validation.

## Acceptance

- One-off events work end to end independently of annual plans, personally and with a second member.
- Date spans, UTC boundary overlaps, spring gaps, fall overlaps, non-hour-offset zones and midnight transitions have deterministic tests.
- Full edits/archive/restore use expected versions. Conflicting save preserves the user's draft and offers reload; late saves cannot close a newer editor.
- Foreign/private events, event IDs and participant links are denied in API and database tests; revoked group access clears an open editor and late responses cannot leak prior data.
- Day/week/month navigation, projected tasks/milestones, native keyboard behavior, 320px/light/dark/axe and authenticated return paths pass built-browser tests.
- Existing content survives the additive migration; all previous suites remain green. One independent review before applying the migration locally and updating the existing draft PR.

## Deferred boundaries

Recurring events/tasks and recurrence exceptions are the next independent slice of 6.2, followed by weekly planning/reminders (6.3). No full phase-6.2 completion claim yet. Hosted Cognito, export/deletion/retention/recovery, AWS resources and release approval retain prior gates. No manual screen-reader audit is implied by axe/keyboard testing.
