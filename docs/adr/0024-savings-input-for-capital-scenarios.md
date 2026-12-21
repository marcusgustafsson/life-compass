# ADR 0024: Explicit savings input for capital scenarios

- Status: accepted
- Date: 2026-12-21

## Context

Monthly savings intentions and named capital comparisons exist in separate workspace-owned flows. A person should be able to use selected savings intentions when exploring future capital without transcribing or silently aggregating all plans. Capital model1 assumes a constant month-end deposit; it cannot represent plans starting or ending during the projection.

## Decision

Add a deliberate, frontend-only source selection using the existing authorized planning read. Default to the server's workspace-local month. Let the person choose eligible active plans in the calculator's currency, show each amount and the exact sum, and replace the monthly assumption only after explicit confirmation. No conversion, automatic save, balance adjustment or plan update occurs.

Use validated decimal strings and BigInt cents, enforce unique source identities, current-workspace ownership, inclusive month bounds and the calculator's amount cap. Zero-valued selected plans are valid. Paused, archived, future, ended and other-currency plans cannot contribute.

Reread the selected month immediately before applying. Compare selected identities, versions and relevant fields; changes require a fresh preview and another explicit confirmation. Unrelated source edits do not interrupt the selection. Failed reads hide unverified source content. Canceling, switching workspace/actor or losing access aborts the panel lifetime and prevents late application. Calculator edits and saving are unavailable while selection is open.

Show a session-only source summary and disclose the limits before confirmation: the copied monthly amount is constant throughout the scenario, and saved comparisons retain assumptions only. They do not retain source provenance or update when a plan changes. Manual monthly/currency edits, resetting, loading or saving a comparison clear that summary.

## Consequences

The existing model, saved-record schema and API remain unchanged. No migration or external service is needed. People can choose which intentions to explore while preserving actual accounts, history and plans. Scheduled deposits, persistent provenance, goal/balance imports and currency conversion require separate decisions and remain out of scope.

The selection model and browser journey cover exact amounts, boundaries, source changes, failures, canceled requests, workspace changes, denied access, keyboard use, responsive layouts and both color schemes. Delivery evidence belongs in the implementation log and existing draft pull request.
