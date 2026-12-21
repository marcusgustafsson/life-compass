# Manual Financial Balances Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Continuous inline execution is already authorized; one final fresh-context read-only reviewer, no implementation delegation.

**Goal:** Deliver exact manual assets/liabilities, currency-separated balances and immutable financial snapshots in personal and group workspaces.

**Architecture:** Extend the existing modular monolith with workspace-scoped accounts and snapshot persistence, server-owned exact decimal arithmetic and native React forms. Reuse existing financial goals without automatic updates.

**Tech Stack:** Existing pinned TypeScript/React/Fastify/Zod/PostgreSQL; BigInt minor units, no new dependencies.

**Spec:** docs/superpowers/specs/2026-12-21-financial-balances-design.md

## Global Constraints

- Start only after reminders pass their final delivery gate. Preserve applied0015; add0016 without dropping data.
- SEK/EUR/USD only for new balance records; individual amounts0..9999999999999.99, at most100 active accounts. No mixed-currency aggregate, floating-point money or inferred exchange rates.
- API decimal strings canonicalized to2 places; UI accepts comma/point. Currency immutable, archived records restorable under capacity.
- Current members collaborate only on group-owned records; personal records stay private. Authorize before replay and use existing group→workspace lock order.
- Stable UUIDs/immutable initial payload for account creation and snapshot capture. Optimistic account versions and explicit unchanged-preview context.
- Historical snapshot bodies never change with current data. As-of date1900-01-01..today workspace-local, max2200-12-31; history and archived-account pages50.
- Swedish native UI, scoped caches/drafts, old-browser-zone readable responses, direct read denials clear frame. No external channels, cloud provisioning or financial advice.

## Review Focus

- A balance edit changes only currency labels or precision: old amounts must not silently change meaning, and totals must remain exact at the largest accepted values.
- A snapshot preview is saved after another member adds, edits, archives or restores an account: changed context must conflict and the visible draft must survive until deliberate reload.
- A capture response is lost, followed by changed account data and retry: authorization and original request identity must return exactly the original snapshot.
- A past-dated snapshot is recorded after a later-dated one: recording order and manual as-of labels must be clear without implying the system observed historical values.
- Membership is revoked or a delayed response arrives after workspace/editor change: private labels, amounts and drafts must not reappear or replace a new editor.

### Task 1: Exact money and current balance book

**Files:** packages/contracts/src/finance.ts, finance.test.ts and package exports; packages/database/src/finance-money.ts, finance-money.test.ts, finance.ts and package exports; packages/database/migrations/0016_financial_balances.sql and journal; apps/api/src/finance-routes.ts, identity/routes.ts, finance.integration.test.ts; docs/adr/0016-manual-financial-balances.md.

**Interfaces:** supportedCurrency enum SEK/EUR/USD; moneyInput string normalized2dp; accountInput={id,kind,title,note,currency,amount}; accountUpdate adds archived and expectedVersion; accountDTO adds workspaceId,version,createdAt. financeContext={asOf,timeZone bounded string}. balanceView={accounts≤100,totals:[{currency,assets,liabilities,net}],financialGoals}. archivedQuery={before UUID?,limit fixed50}; archivedView={items≤50,nextCursor}. createFinanceStore(pool).context/read/archived/create/update(actor,w,...). GET /api/workspaces/:id/finance/context|accounts|archived and POST /accounts, /accounts/:accountId/edit. financeMoney module parseMinor/formatMinor/sumBalances returns strings and never Number money.

- [x] Write literal contract/money tests before modules: 0.10+0.20=0.30; zero; negative net; maximum100-item sum999999999999999.00; separate currencies; reject -1,+1,1e3,1,000,0.001,14-digit integer and unsupported code; normalize10→10.00/10.5→10.50. Run focused Vitest; Expected: missing modules RED. Implement exact arithmetic/contracts; same tests GREEN.
- [x] Write real-PG/API tests before tables/routes: default empty/no writes, create/edit/archive/restore, optimistic conflict, same-id replay after edit, changed payload conflict, currency change rejected,100/101 cap, archived pagination/cursor ownership, group member versus private/outsider, direct wrong-workspace/precision/identity/version writes, membership held-lock recheck. Upgrade15→16 seeds reminder states/delivery/weekly/recurrence rows and compares them unchanged. Run focused integration; Expected: missing tables/routes RED.
- [x] Implement0016 RLS/grants/guards and store/routes with fixed transaction locking, normalized initial payloads and server clock/context. Financial goals come from authorized existing readGoals and retain their original currency; no goal mutation/automatic total inclusion. Add precise OpenAPI schemas/errors. Run focused/full PG,unit,types/lint/format/build; Expected: all pass. Commit without persistent0016 application.

### Task 2: Immutable financial snapshots

**Files:** extend unapplied0016; packages/contracts/src/finance.ts; packages/database/src/finance-snapshots.ts; apps/api/src/finance-routes.ts and finance.integration.test.ts.

**Interfaces:** snapshotInput={asOf,note}; snapshotPreview={snapshot,expectedContext:string}; snapshotCreate adds requestId and expectedContext; snapshotDTO includes id,workspaceId,asOf,recordedAt,revision,authorId,authorName,schemaVersion1,snapshot. capture/list/detail/preview(actor,w,...); POST /finance/snapshot-preview|snapshots; GET /finance/snapshots?before=UUID returns{items≤50,nextCursor} with summaries only(id,workspaceId,asOf,recordedAt,revision,authorName,saved totals); GET /finance/snapshots/:snapshotId returns the full authorized immutable snapshotDTO. Context follows the established weekly immutable-preview pattern, computed from the exact active-source rows in the same transaction.

- [x] Write failing tests for immutable capture after account edit/archive/restore; preview conflict on added/changed/archived/restored account; original request replay after context change; different same-id payload conflict; two same-date revisions; forbidden future date/invalid date; backdated snapshot labels/recording order; exact currency-separated totals;50-page cursor isolation and detail ownership; summary lists exclude account bodies/notes; raw immutable body/identity/update/deletion denial; held member-removal versus capture. Expected: missing functions/routes RED.
- [x] Implement additive snapshot/request tables, bounded row projections, server-local as-of validation, fixed snapshot schema, authorized stable capture identity and immutable constraints. Capture source and context under the existing workspace lock; no nested reconstruction on read. Run focused/full PG and unit/static/build; Expected: all pass including restricted migration owner. Commit.

### Task 3: Native balance and history journey

**Files:** apps/web/src/finance/{page,forms,messages,view,styles.module.css}; account/router.tsx; workspace/overview navigation; contracts/accounts returnPath; e2e/finance.spec.ts; narrowly scoped disposable-DB fixtures only if needed for pagination/upgrade.

**Interfaces:** `/workspaces/:id/finance`, label Ekonomi; per-currency asset/debt/net cards, account create/edit/archive/restore, archived50-page list, existing financial goal links, preview/capture form and immutable50-page snapshot summaries with on-demand authorized detail. Inputs handle decimal comma without localized float parsing. Every form/query/mutation stays actor/workspace/editor scoped. Use server asOf for date limits and string time labels.

- [x] Write/run built-browser RED before UI: create asset0,10 and0,20 plus debt0,15 gives0,15net; separateUSD; edit/archive/restore; preview changed in other tab conflicts without discarding note; capture then edit current data preserves exact historical body; lost capture response retry creates one revision; backdated labels clear; private versus group collaboration; direct history-list/detail denial clears cached frame; delayed old editor/workspace completion; archived/history pagination; anonymous return; actual dark/light axe, keyboard/focus and320px screenshots. Expected: missing page/flow RED.
- [x] Implement native Swedish UI with explicit currency meaning, immutable-currency edit explanation, source choices and deliberate snapshot confirmation. Handle loading/empty/error/conflicts, stable retries and same-scope reconciliation; preserve drafts through transient revalidation and destroy on denial. Run focused desktop/mobile, inspect theme/focus screenshots, then full app/catalog/PG/unit/infra/static/build/synth; Expected: all pass. Commit and record actual evidence.

### Task 4: Single review and delivery

- [x] Run one fresh-context read-only whole-branch review with skill template, plan/spec and Review Focus verbatim; regrade every finding/declined behavior, one Important/Critical RED→GREEN fix pass and green complete suite, preserve Minors.
- [x] Apply reviewed0016 locally without dropping data. Through the actual authenticated frontend proxy, create exact asset/debt records, preview/capture, change current data and verify original history/replay. Update ADR/README/roadmap/evidence/continuation decisions with actual results and limits.
- [ ] Push/update existing draft PR, verify both exact-HEAD CI runs, preserve all rulings/minors before removing only this plan's scratch. No merge/cloud deployment. Epic7.1 remains in progress until savings/expenses/scenarios are implemented separately.
