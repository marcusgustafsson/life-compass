# ADR 0031 · Overview checklist

Accepted on 2026-12-22. Extends [ADR 0011](0011-workspace-goals-and-everyday-planning.md).

## Scope

Put one checklist below the overview header. When the dashboard shows a specific workspace the list is fixed to it. The combined dashboard opens the personal list and lets the user explicitly switch that list to a group. The audience indicator and inline capture belong to the selected list. The local selector does not change the rest of the dashboard.

Use the existing authorized task read endpoint for the selected workspace. Cache by actor and workspace, discard on unmount, cancel reads through the query signal and hide content during access revalidation. Avoid loading all task lists for the combined view. The endpoint returns the full selected list, including archived records. Five is a presentation limit. Revisit server pagination as lists grow.

## Behavior

Exclude archived and paused tasks. Sort by the earlier of planned and due dates, then priority and Swedish title. Put the latest quick capture first. Retain newly checked rows for immediate undo. Showing completed tasks reveals them first and opens the full list. Hiding them clears the visible checked rows. Reopening restores the previous state when the current session still has its matching version. Otherwise follow the tasks page and reopen as planned.

The arrow reveals details and nested checklist controls. Checking one entry never completes a task. The inline editor changes title, description, dates and priority. Project, parent, other relationships, assignment and checklist structure remain in the full editor. The existing optimistic version protects every edit and the dashboard does not infer a goal update from a task change.

## Recovery

Show the pending checkbox state for the affected row. Update the scoped list from the confirmed task, reject older versions and refresh summary and task views after a successful write. On failure roll back the temporary state and offer a fresh read. A failed request can have reached the server. No automatic write retry. Switching lists discards unsubmitted edits and never moves a draft to a different audience.
