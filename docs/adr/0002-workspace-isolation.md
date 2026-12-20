# ADR 0002: Workspace ownership and defense in depth

Date: 2026-12-20. Status: accepted design baseline; enforcement unimplemented.

## Context

A household relationship is not permission to read a person's private goals or reflections.

## Decision

Treat personal and shared workspaces as separate authorization boundaries. A combined dashboard is an authorized read projection. Check membership in every server use case, constrain same-workspace references and apply PostgreSQL RLS with a restricted runtime role and transaction-local identity. Add individual sharing later through explicit, previewed copies of selected assessment fields.

## Alternatives and tradeoffs

Frontend filtering fails to protect the API. Application-only authorization is easier but has no database defense. Per-household databases increase migration/operations burden. RLS adds complexity around pool reuse, migrations and policy recursion; tests must exercise the actual application role.

## Security and operations

Missing identity fails closed. Revocation affects jobs, exports and caches. Migration/admin roles remain separate from normal requests. Audit sharing and member changes without content in logs.

## Consequences

All resource queries and composite foreign keys carry workspace context. Private content is never merged into shared history implicitly. Copy sharing is intentionally not a general resource-grants system.
