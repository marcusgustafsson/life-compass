# Calendar week implementation plan

> **For agentic workers:** Use executing-plans for inline work. Check each outcome against the spec.

**Goal:** Compare all seven days by hour and see planning context without leaving the calendar.

**Architecture:** Derive daily geometry from calendar intervals. Isolate the read-only planning panel and retain the existing editor, workspace guard and routes.

**Tech Stack:** React, TypeScript, CSS Modules, TanStack Query, Vitest and Playwright.

**Spec:** [Approved design](../specs/2026-12-21-calendar-week-design.md)

## Global Constraints

Swedish externalized labels, ADR 0012 server time, ADR 0018 glass tokens, keyboard access at 320px. Same actor/workspace and week keys, no new API, storage or calendar connection.

## Review Focus

- Year boundaries need ISO numbering even when the week spans years.
- Touching appointments can reuse lanes. Overnight events must end at midnight in the first column.
- Dense and clock-change days retain a usable agenda with exact offsets.
- Delayed week data must disappear when moving to another week or losing access.
- Narrow screens must still expose the other days and editor focus.

## Task 1. Week projection

- [x] In apps/web/src/calendar/week.test.ts assert weekNumber('2026-12-28') equals 53, lane reuse and midnight clipping. Exercise short, crowded and irregular days.
- [x] Run pnpm exec vitest run apps/web/src/calendar/week.test.ts and observe missing behavior.
- [x] In week.ts, implement weekNumber(monday: string), day layout from CalendarDay and timed intervals, and the agenda fallback. Rerun tests.

## Task 2. Week journey

- [x] Add a test in e2e/calendar.spec.ts for Vecka 1, overlap, panel toggling, filtering, next week, mobile, keyboard, errors and axe. Run against the old build and verify failure.
- [x] In apps/web/src/calendar/page.tsx integrate Week with data, actor, date, edit and workspace. Keep day/month views and native controls. Add week-view.tsx, panel.tsx, week.module.css and externalized messages. Use seven equal columns, a scrollable day, a compact selectable mobile timeline and agenda. Reuse EventEntry, weekly and everyday read contracts. Check delayed/denied requests.
- [x] Run pnpm build and pnpm test:e2e for calendar, recurrence and weekly with TEST_DATABASE_URL from the local setup. Inspect screenshots, resolve regressions and run pnpm test, typecheck, lint and formatting.
- [x] Record evidence and remaining limits in docs/roadmap.md and the implementation log. Keep changes local.
