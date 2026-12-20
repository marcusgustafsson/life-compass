# Core life planning: compass, wheel and selected sharing

The user explicitly authorizes continued roadmap execution without intermediate approval. Continue inline in the existing isolated branch/PR. Use the existing stack and no new dependencies. Complete phases 4.1–4.3 before proceeding to annual planning in a separate plan.

## Compass

Each personal/group workspace has independently configurable compass items: area, role, mission, value, principle, boundary, vision, more and less. An item has a required title (1–80), description (0–4000), desired future (0–2000), optional principles (0–2000), version and archive flag. Use the same native editing form for these related items. No compulsory default areas; offer Swedish guidance/examples without inserting fictional content. Areas are archived, never deleted, preserving future references. Members can edit group content; only the personal owner can edit private content. Updates require expected version; conflicts preserve the draft and offer reloading. No cross-workspace moves.

## Wheel and history

A submitted assessment contains title, explicit assessment date, server recorded time, immutable entries referencing active areas in the same workspace. Each entry snapshots the area title and has satisfaction/importance (integers 1–10), desired state, priority, reflection and improvement (optional text up to 2000 each). Require 1–30 distinct active areas. Submitting is explicit; subsequent changes create a new assessment. Area rename/archive cannot change recorded history. Show a labeled interactive bar visualization (equivalent to a radar, easier at 320px) with native buttons selecting an area, plus an accessible table containing the same values. Select two assessments for comparison by stable area ID; missing areas show a dash, never zero. No total life score or health claims.

## Selected sharing

Only the personal owner can publish an explicit copy of selected areas and selected fields from their personal assessment into a group they currently belong to. Start with no fields selected. Preview the exact title, date, author and selected fields before a separate confirmation; never include private text implicitly. Server rebuilds the copy from the immutable source and an allowlist, not client-supplied content. A group can read the copy but cannot edit it or follow a private source ID. Source assessment/workspace IDs are not returned in group DTOs. Group-owned assessments remain independently editable only through new assessments.

A copy records its author and date; members cannot alter the author's copy. The author can revoke it, including after leaving the destination, through their own published-copy list. That list contains only copies they authored and destination name as it was recorded at publication, not current group data. Group list reads always require current membership. This narrow author-management permission does not grant renewed group access.

## Data and authorization

Separate reviewed migrations for compass items, immutable assessments/entries and shared copies. Force RLS, restrict runtime grants and use transaction-local server actor. Unique (workspace_id,id) keys and composite assessment/area FKs prevent cross-workspace references. Grant updates only to compass editable columns, no assessment updates/deletes and no shared-copy update. Writes lock the authorized workspace, and group membership changes serialize against a group lock; recheck after locks. Use one transaction for captures/copies; source labels come from locked current compass data, never caller labels.

## UI and failure behavior

Routes `/workspaces/:id/compass`, `/workspaces/:id/wheel`, `/workspaces/:id/shared`, linked from selected/combined overview cards. Always show the selected workspace name and an overview link for switching. Preserve signed-out deep links. Server query keys include actor/workspace and consume abort signals, attempt network reads offline, clear private content during pending revalidation and on identity/access changes. Forms are keyed by workspace so drafts never cross boundaries. Mutations use existing CSRF/Origin. Failed saves preserve draft; 409 explains concurrent change, 404/401 clears inaccessible private content. Swedish strings outside JSX, native labeled controls, visible keyboard focus, 320px and light/dark axe.

## Delivery

TDD with real PostgreSQL/API and built browser journeys. Verify upgrades preserve existing accounts/content and immutable history. One independent final review; fix Important/Critical with regressions. Update roadmap honestly, push existing draft PR, verify both CI runs. No merge, live Cognito, paid cloud provisioning or external messages. Annual planning is the next independently planned subsystem.
