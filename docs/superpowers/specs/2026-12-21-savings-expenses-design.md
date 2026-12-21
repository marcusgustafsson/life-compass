# Manual savings plans and upcoming expenses

Prepared while the financial-balance delivery gate runs. This is a planned follow-up, not implemented functionality. Implementation starts after balances pass review, full regression, persistent verification and exact-HEAD CI. Continuous local roadmap execution is authorized; the defaults below are executor choices.

## Scope and alternatives

Extend manual finance with monthly savings intentions and dated major expenses. Keep both independent from actual assets/debts and financial-goal progress: recording a plan never claims money was transferred or spent. Existing financial goals and annual milestones remain accessible through their current routes. Capital scenarios follow separately, after these inputs are usable.

Embedding everything in a projection editor would delay ordinary planning and make expected expenses harder to find. A transaction ledger would introduce accounting and reconciliation outside the brief. Workspace-owned savings plans and expense intentions are the smallest coherent next journey.

## Data and behavior

A savings plan has client UUID, title 1–80, note 0–2000, currency SEK/EUR/USD, exact monthly amount 0..9999999999999.99, inclusive startMonth/endMonth (end optional), paused, archived and optimistic version. Months are 1900-01..2200-12, and end cannot precede start. Currency and initial creation identity stay immutable. Pausing leaves the intention visible and excludes it from scheduled monthly totals; archiving moves it to paged history. No recurring transaction, balance update, reminder or goal-progress write is generated.

An expense intention has client UUID, title 1–80, note 0–2000, immutable currency, exact amount in the same range, date 1900-01-01..2200-12-31, completed, archived and optimistic version. A past date is valid and an incomplete expense is visibly overdue relative to server workspace today. Marking it completed only changes planning status; it does not assert an account transaction. Archive is the deliberate cancellation/removal from active planning; restore preserves the original currency and identity.

Each workspace permits at most 100 unarchived plans and100 unarchived expenses, including paused/completed records. Archival lists page 50 with authorized UUID cursors. Creation deduplicates a stable UUID and normalized immutable initial payload after authorization. Edits use expectedVersion. Changing an active/paused/completed record does not change saved balance snapshots.

## Monthly projection

A person selects a month in `/workspaces/:id/finance/planning`, initially the server workspace-local month. Show all bounded active plans/expenses and separate totals per currency. Monthly savings includes unarchived, unpaused plans whose inclusive range contains the selected month. Planned expenses includes unarchived, incomplete expenses dated in that month. Overdue expenses are a separately labelled total and list of incomplete dates before server today; do not silently include them as this month's costs. No net budget or mixed-currency aggregate is inferred.

Money remains canonical two-decimal strings; UI accepts comma/point. Reuse BigInt minor units, with 100-record maximum totals. Month comparisons use validated ISO strings, never browser-local Date parsing. The server returns today, zone and selected month; browser zone support cannot make readable data disappear. A future month remains an intention, not a forecast or guarantee.

## Privacy and implementation boundaries

Personal plans remain private. Current members collaborate only on their group's records. Authorize and take the existing group→workspace lock before every read/write/replay. ForceRLS, narrow column grants, immutable currency/identity, explicit amount range/scale and date constraints, version/capacity guards and no runtime deletion defend direct database access. Add migration 0017 only after 0016 is reviewed/applied; preserve existing snapshots/reminders and all prior migrations.

Use a separate native Swedish planning page linked from Ekonomi and back to the balance book. Forms, caches and delayed actions remain actor/workspace/editor scoped. Stable creation retries, meaningful conflicts with deliberate reload, query-read errors separate from confirmed POST outcomes, direct denials clearing the frame, preserved transient drafts and enabled focus fallbacks follow the reviewed balance flow. Reuse existing controls/tokens; no new dependencies.

## Verification and release limits

Pin zero/maximum/decimal arithmetic, month/year boundaries, inclusive date ranges, pause/complete/archive exclusions and independent currencies. Test raw role validation,100/101 limits, cursor isolation, old payload replay after edits, simultaneous members and held removal locks. Upgrade 16→17 retains balance bodies/request identities and reminder/weekly/recurrence rows unchanged.

Built-browser journeys cover creating a monthly intention and future expense, selecting months, pausing/resuming, completing/reopening, archive/restore, conflicts, failed reads after successful mutations, response loss, private/group access, stale scopes, full sign-in return, keyboard/focus at capacity, long text and light/dark 320px previews. One final independent review and one RED→GREEN fix pass precede persistent application and authenticated proxy verification; both exact-HEAD CI runs gate delivery. Capital projections, external finance sources and hosted real-data use remain separate work.
