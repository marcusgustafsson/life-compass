# ADR 0001: Modular monolith and owned interface

Date: 2026-12-20. Status: accepted baseline from the user's specification; implementation pending.

## Context

Kompass is a long-lived family planning product with tightly related domains and strong privacy boundaries. The initial scale does not justify distributed services.

## Decision

Use a pnpm TypeScript monorepo, React/Vite SPA, Fastify REST API, Zod/OpenAPI contracts, Drizzle/PostgreSQL and TypeScript CDK. Own the semantic HTML/CSS Modules design system. Introduce modules/packages only with a real consumer. Use Swedish UI with English code/docs.

## Alternatives and tradeoffs

Microservices increase deployment and transaction complexity. A large full-stack framework could reduce setup but departs from the requested explicit API boundaries. A prebuilt UI library could accelerate screens but conflicts with the user's custom-design requirement. The chosen design costs more initial component work and keeps deployment/database choices understandable.

## Security and operations

Centralize authentication and shared authorization primitives without removing domain-specific checks. One API simplifies redaction and request tracing; one process increases shared failure scope. PostgreSQL transactions preserve consistency across related changes.

## Consequences

Local development must work without AWS. CI and migrations are foundational. Deployment compute remains separately decided in ADR 0004; this decision does not authorize provisioning.
