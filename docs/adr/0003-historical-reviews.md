# ADR 0003: Immutable recorded review snapshots

Date: 2026-12-20. Status: accepted design baseline; implementation pending.

## Context

Editing today's goal must not change what an earlier review recorded. Reviews can be entered after their reporting period.

## Decision

Persist schema-versioned snapshots atomically with submitted reviews. Store explicit period start/end separately from recorded-at time. Retain the state captured at recording, not an invented period-end state. Corrections append a revision with provenance. Restrict normal application update/delete access to submitted snapshots.

## Alternatives and tradeoffs

Reconstructing from current values is incorrect. Full event sourcing could replay history but adds disproportionate complexity. Snapshots duplicate data and need versioned readers; their semantics are much clearer.

## Security and operations

Snapshots inherit workspace privacy. Do not embed private source content in shared reviews. Define a privileged audited erasure flow; snapshot immutability does not override deletion obligations. Backups and exports need the same privacy boundary.

## Consequences

Review capture needs a consistent transaction/isolation strategy. Compare recorded snapshots directly; never silently migrate them to a new meaning. Test concurrent updates and late quarterly reviews.
