# ADR 0026 · Life Wheel dimensions and revisions

Accepted on 2026-12-22 for WHEEL-01. Extends [ADR 0009](0009-core-planning-and-selected-copies.md) and [ADR 0019](0019-native-data-visualizations.md).

## Area identity

A life area is a compass item in exactly one workspace. People can choose the Swedish nine-area starter set when that workspace has no areas, including archived ones. This explicit action avoids inserting assumed priorities into existing compasses. Setup holds the same workspace lock as the editor. The existing compass manages additions, renames, descriptions and archiving.

Save the complete active ordering with its expected sequence of IDs. The server validates a permutation, checks the active set and order under lock, and persists the positions together. Conflicting orders require a reload. Unpositioned items follow positioned ones in title and ID order. Existing weekly review contexts and other pickers keep their original order.

## Recording and editing

Migration 0023 preserves existing ratings, historical titles, free-form aspirations and notes. Unknown historical descriptions and numeric targets stay null. The three subjective ratings (satisfaction, importance and desired satisfaction) each accept 1 through 10 or no value. A text-only entry is valid. Each selected area needs at least one rating or nonblank text. New notes distinguish what works, possible changes and next steps.

Capture the area ID, title, description and relative position from authorized active items inside the creation transaction. The editor sends the area version to detect changes after rendering. Older clients without this field capture the definition current at save time. The runtime cannot change submitted entries. Editing starts a new independent assessment based on the selected one, retaining its assessment date unless changed. Inactive areas stay in the original. Existing published copies and historical reviews stay intact.

## Presentation and boundaries

The SVG shows 3–12 axes with numbered keyboard controls. Fewer or more areas use bars and the same accessible table. Plot only present ratings and close a polygon only for a complete series. Match history by stable area ID. The table retains unmatched areas and shows deltas only when both values exist. A dual-dimension mode compares two current series while the table keeps historical values. No score aggregates unrelated areas.

Show up to three prompts in area order. Ask about attention when importance is at least 8 and satisfaction at most 5, a next step when the desired increase is at least 3, or what helped when satisfaction rose compared with a selected earlier assessment. These are reflection prompts, without diagnosis, ranking or a prescribed action.

Only a selected workspace requests its latest rating projection. It contains the assessment date, area titles and three ratings. No titles of assessments, descriptions, free text or private identifiers are returned. The combined view skips this request. The group wheel remains an independent collaborative record. Existing shared copies omit missing ratings and continue to allow only the existing explicit field selection. New qualitative fields and target ratings stay within their source workspace until WHEEL-02.

## Limits

Up to 30 areas per assessment. Historical labels cannot be reconstructed if the source never stored them. No persisted incomplete drafts, automatic publishing or partner comparison in this increment.
