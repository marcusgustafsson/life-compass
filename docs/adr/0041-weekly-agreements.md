# ADR 0041 · A shared weekly conversation and confirmed plan

2026-12-25. Local phase 6 decision for participant review. Extends [weekly planning](0014-weekly-planning.md), [household meals](0023-food-and-household.md), [directed check-ins](0037-directed-check-ins.md) and [family activities](0040-family-activities.md).

## One shared draft

Keep the existing Monday and group plan as the only guide identity. Migration 0032 extends the four stored positions with dinners, groceries and summary. Preserve old versions and absent notes. Opening a week does not start a conversation. Explicit start creates a plan only when missing. A personal workspace has no shared guide.

Five optional fields hold the group's words about needs, time together, anticipation, omissions and help. Each field is limited to 1,000 characters. Everyone currently in the group, including later members, can read and edit these words. The UI explains the audience before entry. Personal check-ins, named disclosures and free reflections are separate. A person must reveal their own authorized check-in view explicitly. No disclosure, exercise answer, contribution, calendar description, private favorite, family highlight or prior review is copied into the agreement.

Save a changed draft after 450 ms of inactivity. Only one save runs at a time. Later typing remains pending. Both position and notes require the reviewed guide version. Retain the last version that changed the notes separately so navigation alone does not produce a second agreement. On conflict, compare with the current group text. Choosing the local proposal applies only edited fields over the reviewed remote version and keeps the group's newer position. A further concurrent change requires review again.

Pause exits locally. Resume fetches the latest group position and text. Do not write personal data into local storage. Offline text stays in memory in the open page. The app warns about unsaved text before unloading. It cannot guarantee recovery after closing the tab before a successful save. Resource editors retain their own explicit save and cancellation. Hold step and pause controls while a resource draft requires attention.

## Reuse and confirmation

Use the existing meal and list editors in the selected workspace and week. A previous dinner may be copied to the same weekday only if free, using its saved recipe version. Recipe ingredients are reconciled on the server. Existing assignment commands reference one shopper task even if the trip takes place before Monday. Calendar, project and task links keep their original identity. Saving an agreement creates none of these resources.

The group guide has three additional routes under its existing path. GET preview builds a versioned projection under the workspace lock. POST confirm accepts only the expected version and a content token. GET history returns the group's stored snapshots for that Monday, newest first. The first step also offers the previous week's most recent agreement.

The server checks group access before all reads, confirmations and duplicate lookups. A token binds the plan, notes version, minimal snapshot and task, event, meal and shopping revisions. A token grants no access. For a new confirmation the server reconstructs and compares the preview inside the same locked transaction as the insert. Changed inputs require another review. Replaying a confirmed token returns its original record. The restricted role can read and insert records under forced RLS, with no update or deletion grant. The foreign key includes both workspace and plan. Existing end-of-week reviews remain independent.

Only explicitly confirmed content enters history. Any current member can confirm on the group's behalf. This is a household record, not a vote. Dinners preserve seven civil days including unplanned dates. The shopping task appears once in its own section. Changing the live schedule, tasks, meals or groceries cannot change a historical version. Changes to live group notes do not erase already confirmed words.

## Limits

Before production, review retention, deletion and export for collaborative records, pagination of long histories, consent for later members and manual accessibility. A visible guide polls the live week every twelve seconds. Server checks apply to every request. Already displayed material cannot be recalled. No new infrastructure, recurring charges or external integrations.
