# ADR 0016: Manual financial balances and immutable history

Status: implementation in progress; migration0016 is not applied persistently.

Each personal or group workspace owns a manual balance book. Personal records remain private; current group members collaborate on group records. No bank, pricing or exchange-rate integration is involved. The first balance module supports SEK, EUR and USD with separate totals, positive asset/debt amounts and exact net subtraction. Existing financial goals retain their currencies and recorded progress independently.

Amounts use canonical two-decimal API strings and BigInt minor-unit arithmetic. PostgreSQL numeric has explicit nonnegative/range/scale checks rather than a precision typmod: invalid raw precision must be rejected, never rounded before validation. At most100 active records bound totals. Currency, creation identity and initial payload remain immutable; archive/restore replaces deletion. Optimistic versions and a stable create UUID protect concurrent changes and response retries.

Workspace authorization and group→workspace locks precede reads, writes and replay. ForceRLS, narrow column grants and a version/capacity trigger defend direct runtime access. Archived records use50-entry cursor pages. Explicit preview/capture now stores immutable snapshot bodies and per-date revisions. History lists contain at most50 saved summaries, with authorized detail reads on demand. Changed source versions, server-local day/zone or author name invalidate a preview. Stable actor/request identity returns the original snapshot after a lost response, even if balances changed later. Historical values are never reconstructed from current balances.

A single independent review, full regression, reviewed additive migration, actual authenticated proxy journey and both exact-HEAD CI runs remain delivery gates. Savings/expenses/scenarios follow in another7.1slice; this is not accounting or financial advice.
