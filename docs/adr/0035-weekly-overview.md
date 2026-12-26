# ADR 0035 · Weekly overview

Accepted 2026-12-23. Amends the default display in [ADR 0031](0031-overview-checklist.md). Retains the warm palette and the existing workspace navigation.

## Decision

Start with the current week. Give direction, progress, today's checklist and the seven-day agenda the available width. Below them, show one workspace at a time across the page, with annual plans in a disclosure in the combined view. Detailed counts and the complete project summary remain on each workspace's own page.

The selected workspace supplies the server's planning date, Monday, week focus and recovery text. In the combined view use the personal workspace for these and read the same Monday–Sunday dates for each authorized workspace. Show each event at its own workspace's display time with the zone when different. Count an event once even if it spans multiple days. Count completed tasks among non-archived, non-paused tasks planned in that week. Count open goals across the corresponding workspaces, excluding archived, completed and paused goals. These measures are independent.

When there are tasks planned today, show them together, including completed items, with explicit sources in the combined view. Each edit stays with its original workspace. New tasks default to the personal workspace in combined mode, with an explicit destination switch and audience reminder. Selecting a different destination discards the old draft. The full list remains scoped to one workspace and uses the existing undated capture behavior. It opens by default if there are no eligible tasks today.

## Day and week navigation

The default day opens on the server's planning date. A weekly list groups events by civil date and discloses remaining tasks on demand. A multi-day activity is shown on each day it touches. All-day events retain their exclusive end date. A timed event spanning midnight shows its start on the first day and its end on the next. The activity total counts each event once. Different workspaces can independently contain events with the same time and title. Keep both.

The activity shortcut and day/week switch use the same local state. Preserve the selection across same-day revalidation while keeping unverified data inaccessible. Reset on a new scope or planning date. Do not write a preference, request additional calendar data or connect external accounts. Opening a specific item uses its own workspace and day. Opening the full agenda preserves the selected view and date and asks which calendar to open in a multi-workspace context.

## Privacy and trade-offs

Reuse the authorized weekly endpoints. The server verifies each workspace separately. The response includes planning data beyond the needs of this page. Project it down before caching, excluding reflections and unrelated records. Never persist a combined record or write a combined result to any group. Key reads by actor, primary workspace and authorized workspace IDs. Abort on unmount, hide while revalidating and discard cached weekly data when unobserved. Failed reads withhold the week and offer retry. Confirm writes against the server's task version before changing totals.

The page makes a weekly read per authorized workspace in combined mode. Revisit a dedicated projection if payload size or the number of groups becomes a bottleneck. A failed weekly read blocks the mixed view so a missing group cannot be mistaken for zero activity.
