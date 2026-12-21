# Savings input for capital scenarios implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans inline with one final independent review.

**Goal:** Deliberately fill the calculator's monthly assumption from eligible selected savings plans.
**Architecture:** Pure selection/preview functions plus a fresh-read panel using existing scoped planning GET; integrate its confirmed result into the calculator's local draft.
**Tech Stack:** Existing TypeScript/React/Zod/TanStack/PostgreSQL test fixtures; no new dependencies or backend changes.
**Spec:** `docs/superpowers/specs/2026-12-21-scenario-savings-input-design.md`

## Global constraints

Base2779ea4, existing isolated capital worktree/PR2. Preserve other worktrees and migrations0000–0018. Current workspace and currency only; exact string money/BigInt; maximum9999999999999.99; inclusive month bounds; explicit replacement, no auto save. Model1 assumes constant deposits and no live source link. User authorization retains continuous inline delivery without another handoff question.

## Review focus

- Selected plan changes while apply read is held: Task1 browser verifies fresh preview and second confirmation.
- Canceled verification followed by a newer draft or in-app workspace: Task1 held-response browser cases.
- Total exceeds the input cap or selection is zero: Task1 unit and browser cases.
- Text month fallback/partial edits: Task1 browser keeps typing possible and prevents wrong-month apply.
- Persistent comparison reload has no live provenance: Task1 browser verifies only assumptions persist and source limitation stays visible before apply.

### Task 1: Selection and complete user journey

**Files:** create `apps/web/src/finance-scenarios/savings-input-model.ts`, `.test.ts`, `savings-input.tsx`, `savings-input-messages.ts`; modify calculator page/styles; create `e2e/scenario-savings-input.spec.ts`.
**Interfaces:** `savingsEligibility(row,month,currency)` reason orundefined; `buildSavingsPreview(rows,ids,month,currency,workspace):SavingsPreview` with exact amount and selected source DTOs; `sameSavingsPreview(a,b)` compares selected source snapshot. Panel props workspace/currency/currentMonthly, onApply(preview,focus), cancel; it reads existing planningView.

- [x] Write selection unit tests with exact0.10+0.20→0.30, inclusive boundaries, inactive/wrong-currency IDs, duplicate/missing/cross-workspace IDs, zero and overflow, selected-vs-unselected version changes. Run focused Vitest; expect missing module.
- [x] Write browser tests for explicit replace/save/reopen, before/after source equality, changed sources, network recovery, held responses/scopes/denial, month fallback and both themes. Run main case against old build; expect missing source action.
- [x] Implement pure selection validation and fresh-read panel; integrate a frozen calculator, cleared stale result, session source display and guarded focus. Preserve model1 and existing saved flows.
- [x] Run all unit tests, typecheck/lint/format/build and focused savings-input/saved-scenario/calculator/planning/group/overview browser regression. Inspect mobile/desktop. Commit after green checks.

### Task 2: Review and delivery

**Files:** ADR0024, roadmap/demo guide/implementation log/continuation decisions and this plan.
**Interfaces:** Task1 output, existing demo and draftPR2; no migration or server update required.

- [x] One fresh read-only review; regrade findings and fix Important behavior regressions RED→GREEN, or add missing verification honestly if guards already work. No re-review; deferred minors stay documented.
- [x] Exercise the actual Alex Demo personal/group source flow with before/after plans/balances/history equality and no automatic scenario write. Inspect320px source preview. Update docs with actual evidence.
- [ ] Push existing branch/PR2, update description around final scope, verify both exact-HEAD CI runs. Retain preview and clean worktree; record final external evidence in PR/ledger.

Local delivery evidence:152 unit tests,140 focused browser cases, static/build checks and actual private/group demo pass. One Important retry-display correction is RED→GREEN, and the Important concurrency coverage gap is closed. Post-push completion of the last external step is recorded in PR2 and the execution ledger against the exact commit.
