# Manual financial balances — epic 7.1 first slice

Prepared while the reminder regression suite runs. Implementation starts only after reminders pass independent review, persistent verification and both exact-HEAD CI runs. The user authorized continuous roadmap execution and opted out of repeated design questions. The choices below are executor decisions, not separately selected preferences.

## Scope and approach

Add a manual balance sheet to each personal or group workspace: named assets and liabilities, exact amounts, totals per currency, and deliberately saved immutable snapshots. Personal records remain private; group members collaborate on that group's records. Existing financial goals remain the authoritative goal feature and are linked from this view, with no automatic progress writes.

The brief asks for financial planning rather than accounting. A current balance book plus immutable snapshots is a coherent first slice. A transaction ledger introduces reconciliation, transfers and bookkeeping that the brief does not require; automatic goal synchronization risks changing meaning without consent. Monthly saving plans, upcoming expenses and configurable projections follow in a separate plan. No bank, market-price, exchange-rate, investment recommendation or external integration is included.

## Amounts and currencies

Support SEK, EUR and USD in this first balance module, each with two decimal places. This explicit bounded set is a product default that can be expanded deliberately. Never infer precision from browser locale or mix totals across currencies. The UI accepts a decimal comma or point and explains that amounts are entered manually; the API accepts decimal strings and normalizes to exactly two digits. Reject signs, exponent notation, thousands separators, more than two fraction digits and values above 9999999999999.99. Zero is valid. Assets and debts are both positive amounts; net balance is assets minus liabilities.

Use integer minor units with BigInt for arithmetic and PostgreSQL numeric with explicit range and scale checks for individual amounts (typmod rounding must not accept excessive input precision). Serialize all monetary values as strings. Totals across at most 100 active accounts can have up to 15 integer digits and may be negative for net balance. No floating-point money or implicit conversion. Tests pin 0.10+0.20=0.30, exact largest sums and negative net balances.

## Current balance book

`/workspaces/:id/finance` presents own/group context, currency-separated totals, a native account form and active/archived records. An account has client UUID id, kind asset|liability, title 1–80, note 0–2000, supported currency, amount, archived flag and optimistic version. Currency is immutable after creation: archive and create a new record to change it, preventing a saved amount from silently being relabeled. Title, kind, note and amount are editable; snapshot history preserves earlier meaning. Archived records remain readable and can be restored subject to the 100-active cap. Page archived accounts in batches of 50; active records are capped at 100 and never silently truncated.

Creation uses an immutable normalized initial payload and stable UUID so a lost response/retry after edits cannot duplicate a record. Changed payload under the same id conflicts. All operations authorize and lock the workspace before row/version/deduplication checks. Existing group lock ordering serializes membership removal. ForceRLS, column grants, state/version guards and same-workspace references defend direct runtime access. Reads never create settings or records.

The view includes existing same-workspace financial goals, displaying their recorded currency independently of the three balance currencies and linking to their existing goal-history route. It does not merge goal progress into net worth or alter it. A goal with another currency remains readable as a separate goal, not a balance total. Existing annual/multi-year goal attachment and milestones remain available through that route.

## Snapshot history

The person chooses an as-of date and optional note, previews the exact active accounts/totals to be recorded, then saves. The server validates as-of dates from1900-01-01 through today's workspace-local date (and no later than2200-12-31). A snapshot records the manual as-of date, actual server recording time, author/recorded name, per-date revision, original account titles/kinds/currencies/amounts/notes and exact totals. Later edits, archiving, renaming or membership changes never reconstruct or modify that body.

A stable client request UUID and immutable normalized request payload deduplicate a lost capture response after authorization. Preview contains an expected context of active account IDs and versions; capture re-reads under the workspace lock and conflicts if any source was added, edited, archived or restored. It never silently captures changed figures. A new capture for the same as-of date creates a visibly numbered revision; history summaries are paged50 by(recorded_at,id) descending with an authorized UUID cursor. Summaries contain dates, revision, recorded author and saved currency totals; account bodies load only when the person opens an authorized snapshot detail. This avoids repeating the already documented weekly-history payload limitation. No deletion or arbitrary update is granted to runtime. Snapshot as-of is the person's statement about their manual figures, not a claim that the system observed those values on that historical day.

## UI and verification

Use Swedish copy, existing semantic controls/tokens/CSSModules and responsive totals/cards plus an accessible history table/list. Avoid a combined currency score or implied forecast. Explicit empty/read/error/conflict/reload states, scoped requests/caches/drafts, stable editor ownership, direct-read denial clearing the outer frame, keyboard focus, light/dark axe and320px layout follow corrected reminders/weekly patterns. A transient read failure retains the inaccessible draft; real denial destroys it.

Additive migration0016 remains mutable until its one independent review and persistent application. Upgrade fixtures preserve reminder preferences, pending/failed/cancelled queue states, immutable inbox, weekly reviews and recurrence. Real PostgreSQL tests cover exact precision, invalid direct role writes, capacity, same-group collaboration versus personal isolation, held removal locks, replay after edit, immutable snapshots, optimistic preview conflict and scoped cursor reads. Built-browser tests exercise the complete entry→edit→preview→capture→later-edit→unchanged-history path, two-person conflicts and workspace/privacy races. Both exact-HEAD CI runs and authenticated frontend-proxy verification are completion gates. No merge, provisioning or hosted real-data use is authorized by this plan.
