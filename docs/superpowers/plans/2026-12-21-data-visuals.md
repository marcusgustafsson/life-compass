# Data Visuals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make the populated planning preview understandable through compact, truthful visual summaries.
**Architecture:** Native React/SVG/CSS presentation over existing authorized responses. Existing workspace revalidation and read boundaries remain authoritative.
**Tech Stack:** Existing TypeScript/React/CSS Modules, Vitest/Playwright; no dependencies.
**Spec:** docs/superpowers/specs/2026-12-21-data-visuals-design.md

## Global Constraints

- Swedish externalized copy; accepted warm glass design; no aggregate life score.
- No backend endpoint, migration, production-auth or AWS changes.
- Missing values are not zero; financial currencies and revisions remain separate and exact in labels.

## Review Focus

- Old revisions or missing currencies must not imply a continuous balance history.
- Null goal progress must not become zero or a completed qualitative score.
- Revoked membership and pending refresh must hide cached new panels.
- Long names, single points, all-negative totals and forced colors stay usable at320px.
- Diagram data is bounded to the current source; pagination and selected-year limits are visible.

### Task 1: Connected visual summaries

**Files:** Create overview/highlights.tsx, visuals/{progress.tsx,visuals.module.css}, planning/radar.tsx, finance/{history-chart.tsx,history-series.ts}; modify overview/page.tsx, planning/{chart.tsx,annual-summary.tsx}, everyday/summary.tsx and finance/page.tsx. Add domain-local unit tests and e2e/data-visuals.spec.ts.

**Interfaces:** ProgressRing accepts percent:number|null and label:string; FinancialHistory accepts the existing snapshotSummary array; WorkspaceHighlights accepts actor/workspace and uses goalsSchema, annualSummary and milestonesRead. No new transport contract.

- [x] Write unit tests for history revision/date/currency ordering and rendered null/real progress; add browser expectations for populated overview, radial comparison and finance plots.
- [x] Run tests and observe missing behavior RED.
- [x] Implement native charts, source-specific labels, compact summaries and scoped overview queries.
- [x] Verify units, types/lint/build and focused desktop/mobile browser tests, including private scope and revalidation.
- [x] Diagnose inherited CI failures from traces, reproduce deterministically if corrections are required, and retain all assertions.
- [x] Inspect actual local demo, run relevant full regression, obtain one final review, update evidence/roadmap and commit/push the authorized draft branch.

Execution evidence: implementation-log.md and ADR0019. The demo journey extends the existing heavy seed test rather than duplicating setup. The separate visual suite covers empty/denial states and finance error/retry. All135 unit,118 relevant app and69 catalog cases passed across the documented runs. The single review's error-state and heading findings were corrected with RED→GREEN evidence. Branch delivery remains the authorized draft PR; full remote CI is pending.
