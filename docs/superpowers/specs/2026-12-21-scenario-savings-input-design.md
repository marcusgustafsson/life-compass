# Use selected savings plans as scenario input

Continue the approved next finance step in the existing isolated capital branch. Let a person deliberately copy an exact monthly amount from selected savings plans in the current workspace into the existing calculator. The motivation is to connect real planning intentions to understandable hypothetical graphs without rewriting actual planning data.

## Approach and scope

Use the existing authorized GET finance/planning endpoint, not a new integration or a live link. A live projection of changing schedules would require a different mathematical model; this slice keeps model1's constant monthly deposit. Automatic aggregation would hide the user's choice. The chosen approach is an explicit month/plan selection with preview and confirmation. No dependencies, schema migrations, backend changes, or automatic writes.

The selected month defaults to the server's workspace-local month. Only unarchived, unpaused plans of the calculator's currency with startMonth <= month <= endMonth (null means no end) are eligible. Show ineligible plans with understandable reasons; do not convert currencies. Users choose one or more eligible plans. Sum canonical cents with BigInt, once per unique identity; reject a total above9999999999999.99. A selected zero-valued plan is valid. Invalid month/duplicate/missing/out-of-scope selections fail closed.

The preview identifies month, selected plan names, exact individual amounts and total, plus current calculator monthly input. Confirmation REPLACES monthly input; it does not add to it. Preserve starting capital, currency, years, rates and inflation. Clear any earlier result and require explicit recalculation. Applying is not saving; the existing save/update flow still governs persistence.

Disclose before confirmation: this is a one-time copy, constant for the entire scenario horizon even if a source plan ends, and no plan/balance is changed. Show the copied sources in the current calculation session. Changes to monthly input or currency, reset/example, opening another record, or loading/saving a record clear that session source display. Rates/years/start/inflation changes may retain it. Saved comparisons retain only assumptions, not source identities or a live connection; disclose that limitation explicitly. Durable provenance, goals/balances imports, schedule-aware models and previously deferred polish are not part of this slice.

## Freshness and privacy

Read fresh on opening and on explicit month changes. Immediately before applying, reread the same workspace/month and compare selected source identities, versions and relevant fields. If any selected source changed/disappeared/became ineligible, display the fresh preview, drop invalid selections, explain the change and require a second explicit confirmation. Do not silently use the new amount or the old amount. Edits to unrelated unselected plans need not interrupt confirmation.

An error while loading/verifying preserves the calculator and selection but hides unverified source content. Retry reads fresh. Denial unmounts and clears content through existing authorization boundaries. Cancel and in-app navigation abort the panel lifetime; late responses cannot alter a newer calculation, actor or workspace. Calculator fields and save controls are unavailable while the panel is open. Focus returns to the originating button after cancellation, or monthly input after applying, only if the user has not moved focus elsewhere.

## Acceptance

Unit tests: inclusive date bounds, paused/archive/other-currency filtering, exact0.10+0.20, zero selection value, no duplicates, invalid/missing/private IDs, sum cap, source comparison ignores unrelated edits but detects selected changes.

Browser tests: explicit preview/replace/recalculate/save/reopen, unchanged source data and no automatic write; native and text-fallback month input; concurrent edit/pause/archive requires review; transient failure/retry and denial; held apply response canceled then new calculator draft; actual SPA workspace switch; light/dark axe and320px. Final independent review, actual local demo with unchanged plans, and exact-commit CI before delivery. Retain the current preview and other worktrees; no merge or AWS deployment.
