# ADR 0029 · Everyday exercises and planning

Accepted on 2026-12-22 for EXERCISES-02. Extends [ADR 0028](0028-guided-compass-exercises.md).

## Navigation and guidance

The combined overview opens the personal exercises by default. A group card and the workspace selector open the group's own exercises. Switching workspace preserves the exercise destination and drops the open editor or result. The first step displays the full audience explanation. Later steps repeat the audience next to progress. A three-step guide describes what to do, highlights the current step and gives an example. Step changes are local. Only pausing or completing writes answers.

## Time and importance

Offer areas from the latest assessment in the active workspace, plus custom names. Keep the assessment ID, date, area ID and importance on an explicitly selected entry. Verify those fields and the title against the immutable assessment and workspace on each write. This allows resuming a draft after a new assessment. Typing a matching title by hand creates no reference. Personal publications and group assessments are separate sources. A shared wheel copy cannot supply areas to another workspace.

Each time estimate accepts 0 to 168 hours with up to two decimals. An empty field means unknown. The two bars compare current and desired time within a single area. Activities can overlap, so the app does not total them or infer an appropriate allocation from importance. There is no calendar access.

## Reflection and planning

Energy is a self-reported effect of an activity. The ideal day exercise compares a weekday, weekend or both. Future sessions offer one, five and ten years. Each horizon has a short optional aspiration separate from the longer answers. When requested, the planning picker reads only the horizon and aspiration of completed future sessions in this workspace. It can fill an empty new goal name or append an aspiration to an annual vision with room for it. The user can edit the text before saving. There is no ongoing link.

## Storage and publication

Migration 0025 extends the allowed kinds on sessions and copies. Existing JSON documents remain valid with the new optional fields. Roll out the migration before accepting new kinds. An older client cannot interpret the added kinds. Preserve the expanded constraints and use a forward fix if new records already exist.

The personal owner can publish selected area, activity or day labels. A selected future horizon includes its short aspiration when supplied. Exclude all other fields from those copies. Saved group answers are visible to the entire group and remain independent of published personal copies.
