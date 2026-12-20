# ADR 0010: Versioned annual planning and recorded reviews

Status: accepted for local preview; hosted-beta release gates remain open.

## Decision

Keep one plan per workspace/year, bounded to 1900–2200, with a persisted IANA time zone, qualitative direction and four quarters. Foundational goals belong to the workspace and may be linked to several years. Numeric values remain exact decimal strings backed by numeric(16,3); decreasing targets are supported. Qualitative goals have narrative/status only. Milestone goals derive progress across all their non-archived milestones, with paused counts explicit and no percentage for an empty denominator. No cross-type score is computed.

All writes use the existing workspace content lock and optimistic versions. Goal edits increment every linked plan version. Milestone changes increment their own plan and plans linked to the old/new goal. Composite references prevent cross-workspace plan/goal/area links, and a plan-year reference constrains milestone dates. Completion time comes from the server. Current membership is required for new assignments; an unchanged historical assignment retains the recorded name after departure.

Reviews use explicit monthly/quarterly/annual periods, separate recorded time, immutable schema-versioned JSON and sequential revisions per period. Capture checks the current plan version under the content lock, then copies direction, linked goals, milestones and current period contributions in one transaction. Each member edits only their own versioned contribution; edits also advance the plan version. A Q1 review recorded later captures the later recorded state for Q1; it never reconstructs March 31. Runtime grants prohibit updating/deleting saved reviews.

Owned native month buttons form an interactive year wheel with chronological keyboard order; the same milestones drive timeline, month detail and counts. No calendar/chart dependency is added. The annual view reads plan, goals, milestones and contributions under one workspace lock, pairing every visible resource with the accepted plan version. Private query/draft state is keyed by actor/workspace/year, cancellable and hidden during authorization checks. Explicit reload denial triggers the whole account privacy reset; milestone saves close only the submitted editor instance. Annual dashboard summaries expose only authorized plan direction, counts and review metadata, not reflection text.

## Consequences

Migrations 0006–0008 are additive. Upgrade tests preserve plans/goals through milestone introduction and milestones through review introduction. Serialized writes prioritize a coherent personal/group plan over high write throughput; reconsider only with measured contention. Year navigation deliberately discards unsaved drafts. Historical snapshots retain names and text as recorded, so export/deletion/retention policy must account for shared history before hosted beta. No production deployment, external calendar, notification delivery or AI provider is introduced.
