# Initial domain model

The [next-generation domain proposal](next-generation-inventory.md#proposed-domain-boundaries) extends this baseline with personal check-ins and directed grants. Local implementations now include [owner check-ins and version-bound grants](adr/0037-directed-check-ins.md) and [immutable directed wheel copies](adr/0038-directed-life-wheels.md). Each directed record depends on both current memberships in one group. Removing either membership permanently ends that disclosure.

Conceptual invariants, not a speculative complete database schema. Implement only the tables required by each slice.

| Entity                            | Ownership and relations                              | Invariants                                                                                     |
| --------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| User                              | External identity maps to internal UUID              | Unique identity issuer + subject; never trust submitted user ID                                |
| Group                             | Shared workspace and group membership                | Group membership alone never authorizes personal data                                          |
| Workspace                         | Personal owner or shared group                       | Personal has exactly one owner; shared can have several authorized members                     |
| GroupMember                       | group + user; owner on group                         | Unique pair; owner/member roles; one owner must transfer before leaving                        |
| Invitation                        | Shared workspace, intended recipient, expiry, status | Single-use acceptance; invited email verified; revoke/expiry checked transactionally           |
| LifeArea / Role / Value / Mission | workspace                                            | User configurable; archive referenced areas instead of destroying history                      |
| Assessment / AssessmentEntry      | workspace, area entries                              | Submitted assessment is a dated snapshot; corrections create another version                   |
| SharedAssessmentCopy              | destination workspace, chosen content, provenance    | No automatic inclusion of private notes or private live resource references                    |
| AnnualPlan                        | workspace + year                                     | Unique `(workspace_id, year)`; year stays independent of other plans                           |
| QuarterlyPlan                     | annual plan + quarter                                | Quarter 1–4, unique per plan; independent theme/priorities                                     |
| AnnualPriority                    | annual plan                                          | Ordered content; no need to convert every priority to a measured goal                          |
| Goal / GoalUpdate                 | workspace                                            | Typed qualitative/numeric/milestone/frequency/financial metrics; update history                |
| AnnualPlanGoal                    | workspace + annual plan + goal                       | Same-workspace links; goal may appear in multiple years                                        |
| Milestone                         | workspace + annual plan; optional goal/project       | Title, description, area, owner, target date, success definition, status, completion date      |
| Review / Snapshot / Contribution  | workspace + plan + explicit period                   | Snapshot and contributions captured consistently; submitted content cannot be updated in place |

## Database rules

Resource tables expose unique `(workspace_id, id)` keys. Child references use composite foreign keys such as `(workspace_id, goal_id)`; a guessed UUID from another workspace must be rejected even if the application has a bug. Add indexes beginning with workspace to actual list/filter queries, plus membership lookup indexes on user/workspace.

Personal workspace owner is unique per user. Shared memberships can span groups; do not model a global partner ID. Assignees must have active membership in the resource workspace at assignment time. A former assignee may remain as historical attribution but has no continuing access.

Use `date` for annual milestone target dates and explicit review period boundaries. Use UTC `timestamptz` for instants; keep IANA time zone separately for local-time scheduling. Money uses currency plus exact decimal/minor-unit representation. Validate measurement units and avoid division by zero.

## Milestones and progress

Statuses: planned, in_progress, needs_attention, completed, paused. Completed requires completion timestamp; reopening clears current completion timestamp while retaining history. Overdue is derived when target date is before the workspace-local current date and status is neither completed nor paused.

Display `completed / eligible milestones` with a documented denominator; proposed eligible means all non-paused milestones in the period. Show paused count separately; zero eligible milestones means no progress figure, not 100%. Quarterly figures use target dates in that quarter. Qualitative goals show narrative/status, never a fabricated percentage. Different metric types are not averaged.

## Review capture

`recordReview(actor, workspace, plan, period, contribution, expectedVersion)` authorizes inside the transaction, validates the requested period, captures plan/goal/milestone state consistently, and stores the snapshot schema version, recorded-at time, explicit period and author. A Q1 review recorded in April captures the state actually recorded in April for Q1; it must not pretend to reconstruct March 31 values.

Serialize snapshot capture and relevant updates using a defined transaction isolation/version strategy and retries. The application role cannot update/delete submitted snapshot rows. Corrections append a revision; privacy erasure follows a separately audited privileged deletion workflow. Immutability is an editing guarantee, not an exemption from account/data deletion.

## Lifecycle

Archive plans/goals/areas to preserve links; exclude archived records by default. Revoking membership immediately denies subsequent access including exports/reviews/jobs. Delete accounts through an explicit lifecycle that considers shared ownership, audit minimization and backup retention. Data export/deletion must be implemented before real personal/group data is accepted in a hosted beta.

## Implemented identity slice

Migration 0001 implements users, groups, group_members, workspaces, invitations and auth_sessions. One personal workspace per user and one shared workspace per group are unique. A deferred group-owner membership FK and serialized group mutations preserve ownership. Migrations 0003–0005 implement compass items, immutable assessments/entries and selected shared copies; annual-plan and later entities remain future work. See [ADR 0008](adr/0008-accounts-groups-and-invitations.md).

## Implemented core planning slice

Compass items support configurable area/role/mission/value/principle/boundary/vision/more/less types. They retain stable IDs through rename/archive and reject stale edits. Assessment entries reference both parent and area through workspace-composite keys and copy the area name at capture. Comparison matches stable area IDs, never mutable names.

Shared assessment copies hold only selected values plus author/destination names recorded at publication, dates and a title. No private source resource IDs are exposed. An author's own published-copy list is separate from group access; revocation removes the copy and preserves source history. These invariants are implemented and covered by real PostgreSQL/API tests, not merely conceptual requirements. [ADR 0009](adr/0009-core-planning-and-selected-copies.md) records the precise boundaries.

## Implemented annual planning (phase 5)

`annual_plans` is unique by workspace/year and stores direction, quarterly text, time zone and optimistic version. `goals` stores type-specific qualitative/numeric/milestone state; `annual_plan_goals` links reusable goals to same-workspace plans. Decimal values remain exact strings at transport boundaries. `milestones` references a plan/year and optional goal/area, records target date, status, server completion time and historical assignee name. Paused and archived entries do not inflate progress denominators.

`annual_contributions` is unique by workspace/plan/period/author, mutable only by that author. `annual_reviews` stores explicit period bounds, capture time, revision and schemaVersion=1 snapshot. Later resource edits and contribution changes cannot change previous revisions. See [ADR 0010](adr/0010-annual-planning-and-recorded-reviews.md).

## Everyday planning implementation (epic 6.1, reviewed locally)

Projects now include purpose, decisions, notes and a descriptive next step under the same workspace and version. The project list shows purpose and next step. See [the upgrade and task linking rules](adr/0042-everyday-shortcuts.md).

Goal events preserve typed financial/frequency/qualitative/numeric/milestone state, dates, assignee attribution and update reasons. Existing goals receive a migration baseline rather than fabricated historical updates. Task/project links do not automatically advance a goal; milestone-derived changes use their existing explicit goal calculation and event history.

`projects` and `tasks` remain independently workspace-owned. Full writes use optimistic versions; tasks have a one-level parent relation, exact date-only due/planned fields, recorded assignees and bounded stable-ID checklists. Completion timestamps come from the server. `workspaces.time_zone` controls the returned task `asOf` date, independently of annual-plan zones. Cross-workspace resource references are denied by API checks and composite foreign keys.

`checklist_templates` copy ordered entries into a task with fresh IDs, under the task version and a combined 30-entry maximum. Later edits never change a copy. Summary counts explicitly exclude archived tasks; open/overdue also exclude paused and completed. Project eligible counts exclude paused tasks and include explicit linked subtasks. No mixed metric or life score is produced. See [ADR 0011](adr/0011-workspace-goals-and-everyday-planning.md).

## Internal calendar (first slice of 6.2)

Workspace-owned events are either civil all-day spans with an exclusive end, or local-time appointments with a named zone, elapsed-minute duration and stored UTC instants. Metadata edits preserve those instants. Recorded participant names survive departure; new assignments require current membership. Participants describe collaboration and never change workspace visibility. Event archive/restore preserves identity and optimistic versions.

The bounded calendar projection combines interval-overlapping events, tasks with a planned date and milestones with a target date. It does not complete tasks, mutate milestones or merge personal content into groups. Recurring series remain the next slice. See [ADR 0012](adr/0012-internal-calendar-times-and-visibility.md).

## Directed exercise disclosures

[Phase 4](adr/0039-relationship-reflections.md) adds six versioned reflection kinds to the existing workspace exercise session. The version of the questions and the version for concurrent edits have separate meanings. A directed disclosure is a new immutable projection to one member of one group. Removing either membership removes the projection. Joint answers and any separately confirmed goals, tasks or priorities belong to the group workspace. No relationship score or implicit copy of personal history is stored.

## Family activities

[ADR 0040](adr/0040-family-activities.md) records the audience and deletion rules. The composite workspace and event key has at most one family classification, optional project reference and editable highlight. Family edits and removals require both the event and link versions. Creating a day uses a request ID unique within the workspace while the link exists. Linking an existing event never creates another. Calendar edits and archives remain authoritative.

Family dates are inclusive in the form. Calendar end boundaries are exclusive. Timed events use the workspace time zone, including the last instant before the event ends. Every overlapping year and month includes the occasion. The annual response omits highlights, project references and exercise answers. No family data is added to historical snapshots. The family view reads active shared compass titles and the latest completed group parenting values answer directly.

## Shared weekly agreements

[ADR 0041](adr/0041-weekly-agreements.md) extends the versioned guide in the existing group week. The position and five optional shared notes use one optimistic version. A separate notes version records the last content change. A weekly agreement references the same workspace and plan. Its token uniquely identifies the reviewed projection for that plan, including source revisions. Confirming again without changing content reuses the saved result even after navigation. The server stores only the reviewed fields in a versioned immutable snapshot. The existing end-of-week review is a separate retrospective.

## Dreams and reflection history

[Phase 8](adr/0043-direction-and-chores.md) adds a versioned, undated dream within an existing workspace. The optional links to a goal and a savings plan use workspace-scoped foreign keys. A confirmed conversion creates a goal and its history event atomically. Annual inspiration selects only local text. The year history projects previously recorded review and agreement fields. A household chore is a task series with an individual assignee. Its occurrence is the task shown in the calendar, project and weekly views.

## Household handoffs

A [handoff week](adr/0044-household-handoffs.md) belongs to one group workspace and one Monday. It retains its version after clearing every choice. Each date and trip kind has at most one assignment or explicit no-trip decision. An assignment stores a member ID, server-resolved name and optional local time. The calendar and weekly conversation read these decisions directly.
