# Capital finance usability implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans inline with one final independent review.

**Goal:** Close the three deferred usability defects in capital comparison flows.
**Architecture:** Retain retry intent locally, provide an explicit copy-note default, and format result decimal strings without Number conversion.
**Tech Stack:** Existing TypeScript/React/Playwright/Vitest, no dependency/API/schema change.
**Spec:** `docs/superpowers/specs/2026-12-22-finance-usability-design.md`

## Global Constraints

Baseline03dbbb3, existing isolated feat/capital-scenarios/draftPR2; preserve other worktrees and local data. Swedish UI; exact canonical decimal money; U+00A0 groups/decimal comma. No changes to model1, saved assumptions, authorization or automatic-write behavior. Retained continuous execution authorization; no merge/cloud action.

## Review Focus

- Failed February then failed March must retry March: Task1 browser verifies requested URL and loaded month.
- A retried month change must clear January's selection even for plans eligible in both months: Task1 browser verifies disabled apply until deliberate selection.
- Failed initial load and failed apply verification need different retry intent: Task1 initial-load regression plus existing held-retry/selection case.
- Copied notes must not update the source record or reuse its identity: Task1 browser compares full original DTO and edited new record after reload.
- Very large negative/positive amounts must not round or overflow: Task1 golden decimal tests plus existing extreme320px projection/table case.

### Task 1: Corrections and regression coverage

**Files:** create `apps/web/src/finance-scenarios/format-money.ts` and `.test.ts`; modify `results.tsx`, `save-form.tsx`, `page.tsx`, `savings-input.tsx`; extend `e2e/finance-scenarios.spec.ts`, `e2e/saved-scenarios.spec.ts`, `e2e/scenario-savings-input.spec.ts`.
**Interfaces:** `scenarioMoney(value:string,currency:string):string` for canonical result values; `SaveScenarioForm.copyNote:string` independent of initial identity; private retry intent `{month:string|undefined,reset:boolean}` captured when an accepted operation starts.

- [x] Add failing exact formatting tests for0.00,999.99,1000.00,280000.00, negative values and9007199254740993.01 inSEK/EUR/USD; run focused Vitest, expect missing module.
- [x] Add browser regressions for successive failed month requests and initial-load retry; extend copy flow with note prefill/edit/reopen and original DTO equality; require grouped result assumptions/graph/table. Run relevant cases against old build, expect wrong retry month, missing note and ungrouped amounts.
- [x] Implement the three narrow corrections with explicit retry intent and string-only display formatting.
- [x] Run `pnpm test`, typecheck/lint/format/build and calculator/saved-scenario/source-input/navigation browser suites. Expect all pass; inspect320px extreme amounts. Commit.

### Task 2: Review, demo and delivery

**Files:** update roadmap, demo guide, implementation log, continuation decisions and this plan.
**Interfaces:** Task1 output, existing persistent demo and draftPR2.

- [x] One fresh read-only review of the complete slice and integration. Grade by user impact; one fix pass with failing regressions for Important defects, no re-review.
- [x] Exercise the actual demo's grouped graph/table and copy-note draft/cancel in private and group scopes. Before/after accounts/history/planning/scenarios must match exactly; no workspace writes. Update docs and mark the three earlier deferrals resolved only with evidence.
- [ ] Push to existing draftPR2, update its description, verify both exact-commit CI runs. Record external results in PR/ledger, preserve preview and clean worktree, remove only this plan's scratch directory.

Local delivery evidence:160 units,56 affected browser cases, static/build checks and actual private/group demo pass. Final review has no Critical/Important issues. One extra direct consecutive-failure retry test is deferred as Minor. Post-push completion of the external delivery step is recorded in PR2 and the execution ledger against the exact commit.
