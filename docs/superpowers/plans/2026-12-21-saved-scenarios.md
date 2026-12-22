# Saved capital scenarios implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans inline with one final independent review.

**Goal:** Persist named personal/group comparisons with safe collaboration and an accessible complete journey.
**Architecture:** Shared normalized contracts, scoped PostgreSQL store and protected REST routes; library/save form integrate with the existing pure calculator.
**Tech Stack:** Existing TypeScript/Zod/React/Fastify/PostgreSQL. No dependencies.
**Spec:** `docs/superpowers/specs/2026-12-21-saved-scenarios-design.md`

## Global constraints

Base984d2ce in existing isolated capital-scenarios worktree; preserve parallel foundation/calendar work. All previous migrations immutable. Persistent0018 is gated on review/verification. Explicit user authorization retains inline execution and existing draftPR2 delivery. No merge or AWS deployment.

## Review focus

- Response loss then replay after another member edited/archived the record: Task1 API and Task2 browser tests.
- Two members competing for a final active slot or one version: Task1 real-PG contention tests.
- Save succeeded but refresh failed: Task2 independently visible confirmation/recovery test.
- Late completion after cancellation/new editor/workspace or denial: Task2 browser scope tests.
- Restored archive cursor and80-character names/100-item focus fallback: Task1 paging and Task2 mobile/keyboard tests.

### Task 1: Validated persistence and API

**Files:** `packages/contracts/src/capital-scenarios.ts`, tests/exports; `packages/database/src/capital-scenarios.ts`, exports; migration0018/journal; `apps/api/src/capital-scenarios-routes.ts`, integration tests/registration; existing calculator model.
**Interfaces:** `capitalAssumptions` with canonical start/monthly/currency, years/rateA/rateB/inflation numbers; `savedScenarioInput/Update/DTO`, `SavedScenario`; `createCapitalScenarioStore(pool)` with read,one,archived,create,update.

- [x] Write failing canonical-assumption and real-PG/API tests for the acceptance/focus cases above. Run focused Vitest; expect absent contract/routes/table.
- [x] Implement normalized contracts and scalar checked migration, immutable model1, locked/RLS store and REST. Preserve existing calculator input and exact model outputs.
- [x] Run all unit and real-PG tests, types/lint/build; expect green. Commit; persistent0018 remains unapplied.

### Task 2: Saved scenario journey

**Files:** `apps/web/src/finance-scenarios/{library,save-form}.tsx`, page/messages/styles; `e2e/saved-scenarios.spec.ts`; supporting fixture seed for capacity/archive acceptance only.
**Interfaces:** Library consumes SavedScenario DTO; Calculator accepts optional initial record and emits confirmed saved record; save form captures canonical assumptions and stable create id, validates title/note and guards lifetime.

- [x] Write browser tests for persistence/copy/archive, conflicts/replays, late responses, read recovery, privacy, capacity/paging, accessible themes/keyboard.
- [x] Run against old built UI; expect missing saved controls. Implement library and save form, preserving the existing calculator's local use.
- [x] Run new and existing finance/scenario/groups/overview regression, all units and static/build checks; inspect desktop/mobile screenshots. Commit.

### Task 3: Review, local upgrade and delivery

**Files:** ADR0022, roadmap/demo guide/implementation log/decisions and this plan.
**Interfaces:** Reviewed migration and both prior task outputs; existing local demo/API and draftPR2.

- [x] One fresh read-only review of complete delta; reproduce/fix Important findings in one pass and verify suites.
- [x] Capture existing persistent finance/planning data, apply reviewed0018, verify data preservation and actual Alex Demo create/open/update/archive/restore flow. Use fictional scenario only.
- [ ] Update documentation and PR scope; push and verify both exact-commit GitHub runs, recording final post-push evidence in PR/ledger. Retain running preview and calendar work.

## Execution evidence

Tasks1–2 and the review/local-upgrade portion ofTask3 are complete.147 units and173 PG tests pass.118 broad browser cases passed, then20 saved cases including the review-requested SPA and held-conflict lifetimes passed;122 distinct cases in total. Static/build/format checks pass. The reviewer found no blocking migration/auth issue; the Important coverage gap was closed without claiming a nonexistent production failure. A reproduced ambiguous status selector was made exact, preserving its original meaning and deadlines.

Reviewed0018 was applied locally after verification.15 existing tables remain byte-for-byte equal in serialized row comparisons before/after migration and after the actual Alex Demo personal/group save/open/update/archive/restore journey. Mobile screenshots were inspected. Copy-note prefilling and earlier numerical grouping are deferred minors. Decisions and their consequences are retained in docs/continuation-decisions.md. The final post-push exact-commit CI evidence and completion state are recorded in the existing [draft PR2](https://github.com/marcusgustafsson/life-compass/pull/2) and execution ledger, avoiding a documentation-only commit that would invalidate that evidence. No merge or AWS deployment.
