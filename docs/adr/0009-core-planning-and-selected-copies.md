# ADR 0009 — Workspace content, immutable assessments and selected copies

Status: accepted for local implementation, 2026-12-20.

## Decision

Compass items belong to one workspace and carry editable type, title, descriptive fields, archive state and an optimistic version. Areas and roles are configurable. Archive preserves referenced history; updating requires the caller's expected version and cannot move an item across workspaces. Group members collaborate on group content; membership never grants access to personal content.

Content writes use the server session actor and a restricted-role transaction. `lock_content_workspace` takes a group lock that conflicts with membership removal, rechecks membership after acquisition and serializes writes on the workspace. Explicit API/store authorization complements forced RLS. The runtime can update only designated compass columns.

Assessments are explicit, dated captures with immutable relational entries and snapshotted area names. Composite `(workspace_id, assessment_id)` and `(workspace_id, area_id)` foreign keys prevent cross-workspace references. Captures check distinct active areas under the workspace lock. Runtime grants prohibit snapshot update/delete. A creation-transaction guard also prevents adding entries after submission; the separately privileged owner retains maintenance/restore access, which must be verified by the later recovery drill. Ratings are subjective 1–10 inputs, never a combined life score. Native interactive bars and a table provide a responsive equivalent to a radar visualization; comparisons match stable area IDs and distinguish missing entries from zero.

Sharing publishes an explicit copy of selected fields/areas from the actor's personal assessment into a currently authorized group. The browser previews the selection, with no fields preselected; the server reconstructs it from a fixed allowlist. It compares the expected preview name with the current author profile, requiring a new preview on mismatch. Copies include recorded author/destination names, assessment date, publication time and selected values. They contain no private source assessment, workspace or area IDs. Group recipients cannot edit or revoke another author's copy.

Authors retain a narrow right to list and revoke their own copies after leaving a group. That author-management response contains only their own published copies and the destination name recorded when published. It does not expose current group state or restore group access. Group-list endpoints still require current membership. Revoke deletes the published copy; it does not delete the source history. This distinction is explicit in the UI.

## Consequences

Migrations 0003–0005 add only the implemented content. API contracts are explicit and independent of database row shapes. All new reads are actor/workspace scoped, cancellable and fail closed on network errors. Transient revalidation hides and inerts the mounted form subtree to preserve unsaved drafts; denial and actor/workspace changes discard it. Context changes do not retain another workspace's drafts. Version conflicts preserve the open draft and offer an explicit latest-version reload.

Snapshots, copies and original personal content have separate lifecycles. Future annual-plan, goal and milestone resources need their own composite references and snapshot invariants. Hosted use still requires export/deletion, recovery, live Cognito and operational release gates. No production readiness is implied by these local tests.
