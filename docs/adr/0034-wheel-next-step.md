# ADR 0034 · Planning a Life Wheel next step

2026-12-22. Extends [Life Wheel snapshots](0026-life-wheel-dimensions.md), [goals and tasks](0011-workspace-goals-and-everyday-planning.md) and [weekly plans](0014-weekly-planning.md).

## Decision

Offer planning when the selected area of a saved personal or collaborative wheel has a nonblank next step. Leave ratings, general notes, comparison prompts and read-only publications alone. A person can save an assessment without planning anything. Choosing to plan opens a local draft with no destination type selected. Changing the area, assessment or workspace discards the draft.

Use the next step as an editable title suggestion. Collapse whitespace for a single line and ask the person to shorten text over 80 characters. Copy only the confirmed title into the same workspace. Group actions require a separate acknowledgement naming the group, cleared when the title or action type changes. This confirmation is part of the interface. Server authorization remains the existing per-workspace check on each operation.

The destination belongs to its workspace independently of the wheel. No source identifier, area link, scores, other notes or assessment title travel with the new item. Do not copy a personal step into a group, promote a partner's publication, attach an annual plan or modify historical entries. This keeps private sharing and revocation independent of planning.

## Writes and recovery

- Create an inbox task or a planned qualitative goal through its existing endpoint. Use the ordinary task or goal editor for further details.
- Only selecting a weekly priority requests the workspace's current Monday and weekly view. Show the date range and existing priorities. Create a plan if absent or append one priority with a fresh ID, preserving existing IDs, links, order and plan notes. Reject an eighth priority. Submit the displayed week's version and require a fresh read and another submission after a conflict.
- A denied weekly read triggers the same access reset as a denied write. Failed reads hide the preview and block the weekly write. An uncertain save offers a link to check the destination. There is no automatic write retry or guarantee of deduplication across deliberate submissions.

The weekly read includes other authorized planning data and has the usual weekly view size limits. A narrow read could reduce that cost later. No new backend, schema or sharing permissions are required.
