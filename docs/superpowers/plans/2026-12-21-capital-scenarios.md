# Capital scenarios implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline, then one independent final review.

**Goal:** Deliver an authenticated, accessible two-scenario capital calculator.
**Architecture:** Pure local exact-money model and React form/results inside existing workspace authorization. No persistence or finance mutations.
**Tech Stack:** Existing TypeScript/React/Zod/BigInt/native SVG.
**Spec:** `docs/superpowers/specs/2026-12-21-capital-scenarios-design.md`

## Global constraints

Use existing dependencies; Swedish externalized copy; currency separation; inputs/results only in memory. Respect existing worktree's parallel calendar edits by working in a separate branch based on6887e6e. No AWS deployment or main merge. Continue under existing user authorization without new process approval gates.

## Review focus

- Negative rates and cent-level rounding must not invent growth: literal model fixtures in Task1.
- Maximal amounts/50 years must remain finite in graphics and readable at320px: Task1 bounds and Task2 browser case.
- Edited inputs must not leave a misleading earlier result: Task2 browser case.
- Actor/workspace changes and revoked permissions must not retain visible old assumptions: Task2 actual API/browser case.
- Comparison lines cannot depend only on color or hover: Task2 keyboard/table/axe/forced-colors cases.

### Task 1: Validated exact projection

**Files:** `apps/web/src/finance-scenarios/model.ts`, `model.test.ts`.
**Interfaces:** `scenarioInput` Zod schema accepts string form fields; `projectScenarios(input)` validates and produces normalized assumptions plus annual points `{year, contributed, a, b, realA, realB}` in canonical decimal strings.

- [x] Write literal tests for0% deposits (100+12×10=220),12% annual nominal growth (100→112.67), end-of-month deposits (0+100/month→1268.25), negative rates, inflation110→100 at10%, cent half-up rounding, invalid bounds and maximal input.
- [x] Run `pnpm exec vitest run apps/web/src/finance-scenarios/model.test.ts`; expect missing-module failure.
- [x] Implement the spec's exact monthly/annual equations, bounded parsing and output types.
- [x] Run focused then `pnpm test`; expect all pass. Commit.

### Task 2: Complete calculator journey

**Files:** new `apps/web/src/finance-scenarios/{page,results}.tsx`, `messages.ts`, `styles.module.css`; update account router, returnPath contract, finance/planning navigation; new `e2e/finance-scenarios.spec.ts`.
**Interfaces:** Consume Task1 schema/projection. Expose `FinanceScenariosPage({session})`, scoped through WorkspaceFrame.

- [x] Write browser tests for inputs/results, example/reset, stale output removal, validation/focus, currency, no writes, frame privacy/recovery, sign-in return, chart data accessibility and maximal320px layout.
- [x] Build unchanged app; run new browser suite; expect missing-route failures.
- [x] Implement form, local state and exact per-year results with native SVG/table and visible assumptions.
- [x] Run browser suite on desktop/mobile, all units, types/lint/format/build; inspect actual screenshots. Commit.

### Task 3: Review and delivery

**Files:** ADR, roadmap, implementation log, demo guide and final plan evidence.
**Interfaces:** Review Task1+2 with spec, final test evidence and decision ledger.

- [x] One fresh read-only reviewer; reproduce/fix Important findings with regression tests. No additional feature work.
- [ ] Run relevant finance/accounts/browser regression and full unit suite; final static/build checks; preserve prior databases (no migration).
- [ ] Record actual evidence and limitations. Push isolated branch and draft PR based on engineering-foundation; confirm its CI checks. Retain ongoing calendar work untouched.

Delivery evidence after the final commit is recorded in the PR and execution ledger. The two remaining checkboxes are pre-push gates, not claims that remote results existed when this document was committed.
