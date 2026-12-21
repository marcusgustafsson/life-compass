# Calendar week with a planning panel

Proposed 2026-12-21. The user chose option B. Detailed interaction choices below are proposed for approval.

## Intent and approaches

Make it easy to scan the coming week, see what is on each day and spot free time. The user wants Outlook's familiar weekly arrangement in the warm Kompass visual language. The current week view stacks seven day lists, so comparing the same hour across days takes scrolling.

- A. A full-width time grid gives each appointment more room. Priorities and undated tasks require a separate trip to planning.
- B. The selected design adds a collapsible planning panel beside the grid. It connects the schedule with outstanding work while preserving a full-width option for busy weeks.

## Week at a glance

Illustrative desktop layout with fictional content. The panel sits outside the seven equal day columns.

```text
Vecka 51   14–20 december 2026     ‹  Idag  ›     Dag  [Vecka]  Månad     + Ny händelse

          Mån 14    Tis 15    Ons 16    Tor 17    Fre 18    Lör 19    Sön 20   Planering  ‹
Heldag              Ledig                                                       Veckans prioriteringar
Uppgifter Boka tid                                                                Mer tid ute
Milstolpar                                        Utkast                        Oplanerade uppgifter
08.00                         Promenad                                            Köp karta
09.00     Möte                                                                  Veckans milstolpar
10.00     Möte fortsätter               Fokus                                     Fre 18 · Utkast
```

A continuous block represents a long event. Follow the active ADR 0018 theme with dark brown translucent surfaces, fine dividers, warm ivory text, champagne focus accents and softly rounded blocks. Use the existing opaque and forced-color fallbacks. Use peach for activities, sage for recovery, lavender for reflection, soft blue for tasks, sand for milestones and neutral for other events. Pair color with text or a recognizable symbol and accessible name. Mark today distinctly from the selected date. Show a thin current-time line only in today's column. Keep weekday headings and the hour scale visible while scrolling.

## Proposed interaction decisions

- Keep the existing default of the workspace's current Monday–Sunday week. One Next action reaches next week. Show the ISO week number and Swedish range including both years when needed. Preserve date picker, today, previous/next, day/month routes, direct links and browser history.
- Keep the full day reachable. Initially reveal 07.00 or the earliest earlier start in the displayed week, with a way to jump to now. Keep the date-only rows compact and expand crowded days in place. Preserve the native Visning selector for keyboard and assistive access, with quick links for Dag, Vecka and Månad on wide screens. Tasks use planned date and milestones use target date. Open their existing destinations.
- Align timed blocks to local time and duration. Split overnight blocks at day boundaries. Place overlapping blocks side by side, allowing adjacent events to share a lane. Provide an accessible daily agenda with exact times, participants, category, series links, source zone and offsets. Use the agenda for dense groups or tiny targets that cannot fit. Never silently omit events.
- Use ADR 0012 server day intervals and display times. When clocks change, a date is skipped or the wall-time mapping is ambiguous, present that day's timed events in chronological order with offsets and an explicit time-change note instead of guessing positions. Suppress the time line when its position cannot be established. Refresh today at workspace midnight using the server context. When the client cannot interpret the workspace zone, revalidate the context periodically while visible and omit the time line.
- Open the existing editor from a block or Ny händelse. Keep archive/restore, conflict recovery, cancellation and keyboard focus return. No drag scheduling, new write operations, redesign of day/month content, external calendar connection or cross-workspace aggregation.
- At narrow widths use seven date buttons with activity indicators, followed by the selected day's timeline. Start on the URL date or today. Selection stays in week mode. Below the timeline, keep a compact agenda of the other days with entries to preserve the at-a-glance week and access to their tasks, events and milestones. Show the panel as an inline disclosure so it never covers the timeline. On wide screens start expanded with a labelled collapse button. Preserve the choice across week changes in the same workspace during the visit.

## Planning data and privacy

Read-only panel with links into existing tools. Use the calendar response for the grid and the selected week's non-archived, unfinished milestones sorted by target date. Use the existing weekly view for the selected Monday's saved priority titles in plan order. If a boundary week is incomplete and fails weekDate, explain why weekly planning is unavailable and skip that request. Show open, unarchived tasks without a planned date from the everyday view, excluding completed and paused tasks. Label these as workspace-wide across weeks. Include due dates where present, earliest first, then undated tasks. Show up to five initially with an expansion control. Do not copy weekly reflections or contributions into the panel.

Load additional data only with the panel open. Reuse scoped TanStack Query keys, actor and workspace guards, request cancellation, and week keys where applicable. Hide stale content during revalidation. Give each section clear empty, loading and retry states. A transient panel failure leaves the grid usable. Access denial clears protected content and triggers the existing access-change flow. Ignore late responses after a week, workspace or identity change. No new dependency, API, persistent preference or migration.

## Acceptance and verification

Before implementing, reproduce the missing week grid and panel in a failing behavior test. Cover overlap lanes, midnight clipping, DST, ISO year boundaries, empty days, crowded days and short events. Verify real navigation and editing, week-specific priorities, undated task filtering, milestones, retry and denial with late responses. Test keyboard operation, focus return, forced colors, long Swedish titles, accessibility checks and no horizontal page overflow at 320px. Inspect populated desktop and mobile layouts, including the collapsed panel. Retain the existing calendar, recurrence and weekly regression coverage. Document verified results and limits in the roadmap. Exact breakpoints, spacing, reusable component boundaries and token choices remain with the implementer.
