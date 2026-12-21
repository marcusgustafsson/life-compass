# Savings Plans and Upcoming Expenses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax. Continuous inline work is authorized; one final read-only reviewer, no implementation delegation.

**Goal:** Add usable monthly savings intentions and upcoming major expenses without changing actual balances or goal progress.

**Architecture:** Extend the modular monolith with workspace-owned versioned savings/expense records and a deterministic monthly projection. Use the reviewed finance mutation/reconciliation and privacy patterns.

**Tech Stack:** Existing pinned React/TypeScript/Fastify/Zod/PostgreSQL and BigInt money; no new dependencies.

**Spec:** docs/superpowers/specs/2026-12-21-savings-expenses-design.md

## Global Constraints

- Planned only. Start after financial balances pass their complete delivery gate. Preserve applied 0000–0016; add reviewed 0017.
- SEK/EUR/USD, amounts 0..9999999999999.99, two-decimal string transport and BigInt arithmetic. No inferred FX or budget.
- At most 100 unarchived records per kind, including paused/completed; archive pages 50. Currency/creation identity immutable; stable initial-payload replay and optimistic versions.
- Months 1900-01..2200-12; expense dates 1900-01-01..2200-12-31. Inclusive plan ranges; past expenses remain valid and overdue status uses server today.
- Authorization/group→workspace lock before read/write/replay; personal/group isolation, ForceRLS, narrow grants and direct-write guards.
- Native Swedish UI, full sign-in return, scoped drafts/caches, no balance/goal writes, no external channels or cloud provisioning.

## Review Focus

- A paused/completed record is restored at capacity: it must count toward the 100-record limit and completion focus must reach an enabled control.
- The selected month differs from today: monthly expense totals and separately labelled overdue figures must not silently change meaning.
- An original create committed but its response vanished before another member edited it: exact retry returns the original identity after current authorization, without duplicating the intention.
- A mutation succeeds while a related list read fails: confirmed status survives and only the affected read region shows a retry state.
- Source membership changes or a late request returns after editor/workspace switches: old private labels and drafts must never replace current content.

### Task 1: Contracts and deterministic monthly projection

**Files:** packages/contracts/src/finance-planning.ts and finance-planning.test.ts; packages/database/src/finance-planning-projection.ts and finance-planning-projection.test.ts; relevant package exports.

**Interfaces:** savingsInput={id,title,note,currency,amount,startMonth,endMonth:null|string}; expenseInput={id,title,note,currency,amount,date}. Updates add paused/archived or completed/archived and expectedVersion. DTOs add workspaceId,version,createdAt and status flags. planningContext={today,timeZone,month}; planningView={context,savings≤100,expenses≤100,totals:[{currency,monthlySavings,plannedExpenses,overdueExpenses}]}. projectFinancePlanning(today,month,savings,expenses) returns exact totals with explicit overdue inclusion independent of selected month.

- [x] Write literal tests:0.10+0.20=0.30; zero/max100 totals; separateSEK/USD; December/January and leap-day boundaries; start/end inclusive; paused/archived savings excluded; completed/archived expenses excluded; an overdue November expense remains overdue when viewing next January but is not January planned spending. Reject signs/exponents/excess precision/unsupported currencies and invalid/reversed ranges. Run focused Vitest; Expected: missing modules RED.
- [x] Implement contracts and pure projection using existing exact-money helpers. Run focused and full unit and static checks; Expected: all pass. Commit.

### Task 2: Authorized persistence and APIs

**Files:** packages/database/migrations/0017_savings_expenses.sql and journal; packages/database/src/finance-planning.ts; apps/api/src/finance-planning-routes.ts and finance-planning.integration.test.ts; route/package registration; docs/adr/0020-savings-expenses.md.

**Interfaces:** createFinancePlanningStore(pool).read(actor,w,month?), archivedSavings/archivedExpenses(actor,w,before?), createSavings/createExpense(actor,w,input), updateSavings/updateExpense(actor,w,id,input). GET /api/workspaces/:id/finance/planning?month=YYYY-MM; GET /savings/archived and /expenses/archived under that root; POST /savings|expenses and /savings/:recordId/edit|expenses/:recordId/edit. Archived responses={items≤50,nextCursor}. Document success and relevant typed400/401/403/404/409 errors.

- [x] Write real-PG/API tests for default read without writes, CRUD/status/archive/restore, current-month projection, immutable currency, replay after edit/changed payload, optimistic conflicts,100/101 bounds including restoration of paused/completed records,50-page cursor isolation, personal/group/outsider access and held membership removal. Direct-runtime writes must reject invalid precision, ranges, identity or version and forbidden delete. Upgrade 16→17 preserves exact financial snapshot bodies/requests and reminder/weekly/recurrence fixtures. Expected: missing tables/routes RED.
- [x] Implement0017 and store/routes with fixed lock order and bounded projections. Explicit numeric range/scale checks reject rather than round input. Run focused/full PG,unit,types/lint/format/build; Expected: all pass. Commit; leave persistent0017 unapplied until review.

### Task 3: Native monthly planning journey

**Files:** apps/web/src/finance-planning/{page,forms,view,messages,styles.module.css}; finance/page.tsx link; account/router.tsx; contracts/accounts returnPath; e2e/finance-planning.spec.ts; disposable capacity/pagination fixtures if needed.

**Interfaces:** protected `/workspaces/:id/finance/planning`; label Sparande och utgifter; month selector; separate savings/expense/overdue totals per currency; create/edit/pause/resume/complete/reopen/archive/restore with explicit planning-only meaning and links back to Ekonomi and existing goals. Follow finance's confirmed-write versus failed-read separation and enabled focus fallback.

- [x] Write/run built-browser RED before UI: create0,10+0,20 plans and0,15 expense; navigate inclusive months, pause/resume/complete/reopen, overdue versus selected-month meaning, archive/restore, exact stable retry after lost response and later edit, conflicting draft/reload, delayed editor/workspace changes, direct denials, unrelated read503 after successful writes, pagination, complete anonymous sign-in return, capacity focus and 80-character titles at 320px/light/dark axe. Expected: missing page/flow RED.
- [x] Implement native Swedish UI; no actual-balance or goal-progress mutation. Run focused desktop/mobile, inspect actual themes/keyboard screenshots and full app/catalog/PG/unit/infra/static/build/synth. Expected: all pass. Commit and record actual evidence.

### Task 4: Single review and delivery

- [x] Dispatch one fresh-context read-only whole-branch review with template, plan/spec and Review Focus verbatim. Regrade by actual effect; one Important/Critical RED→GREEN fix pass and green complete suite; preserve every Minor/declined judgment.
- [x] Apply reviewed 0017 locally, preserve data and verify actual authenticated frontend-proxy planning/status/projection flow plus unchanged balance history. Update README/ADR/roadmap/evidence/decisions with real counts and limits.
- [ ] Push/update existing draft PR, verify both exact-HEAD CI runs, preserve all rulings/minors before removing only this plan's scratch. No merge/cloud deployment. Capital scenarios remain the next 7.1 slice.

The remaining remote checkbox is a pre-push source snapshot. Final exact-HEAD CI evidence is recorded in PR1, the execution ledger and delivery response after push, avoiding a verification-only commit that would itself require another pair of runs.
