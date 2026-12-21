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

- [ ] Write failing canonical-assumption and real-PG/API tests for the acceptance/focus cases above. Run focused Vitest; expect absent contract/routes/table.
- [ ] Implement normalized contracts and scalar checked migration, immutable model1, locked/RLS store and REST. Preserve existing calculator input and exact model outputs.
- [ ] Run all unit and real-PG tests, types/lint/build; expect green. Commit; persistent0018 remains unapplied.

### Task 2: Saved scenario journey

**Files:** `apps/web/src/finance-scenarios/{library,save-form}.tsx`, page/messages/styles; `e2e/saved-scenarios.spec.ts`; supporting fixture seed for capacity/archive acceptance only.
**Interfaces:** Library consumes SavedScenario DTO; Calculator accepts optional initial record and emits confirmed saved record; save form captures canonical assumptions and stable create id, validates title/note and guards lifetime.

- [ ] Write browser tests for persistence/copy/archive, conflicts/replays, late responses, read recovery, privacy, capacity/paging, accessible themes/keyboard.
- [ ] Run against old built UI; expect missing saved controls. Implement library and save form, preserving the existing calculator's local use.
- [ ] Run new and existing finance/scenario/groups/overview regression, all units and static/build checks; inspect desktop/mobile screenshots. Commit.

### Task 3: Review, local upgrade and delivery

**Files:** ADR0022, roadmap/demo guide/implementation log/decisions and this plan.
**Interfaces:** Reviewed migration and both prior task outputs; existing local demo/API and draftPR2.

- [ ] One fresh read-only review of complete delta; reproduce/fix Important findings in one pass and verify suites.
- [ ] Capture existing persistent finance/planning data, apply reviewed0018, verify data preservation and actual Alex Demo create/open/update/archive/restore flow. Use fictional scenario only.
- [ ] Update documentation and PR scope; push and verify both exact-commit GitHub runs, recording final post-push evidence in PR/ledger. Retain running preview and calendar work.
