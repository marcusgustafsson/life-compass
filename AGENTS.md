# Kompass engineering instructions

Kompass helps people and groups of family or friends live intentionally. Read [product direction](docs/product-vision.md), [requirements](docs/requirements.md), and [roadmap](docs/roadmap.md) before changing behavior.

## Architecture and technology

- Build a modular monolith; add modules and shared packages only when used by a real vertical slice.
- Use pnpm, strict TypeScript, React, Vite, React Router, TanStack Query, CSS Modules and CSS custom properties; Fastify, REST/OpenAPI, Zod, Drizzle and PostgreSQL; AWS CDK in TypeScript.
- Do not use Tailwind, shadcn/ui, Material UI, Bootstrap or prebuilt UI component libraries. Document narrowly scoped chart/calendar library decisions in ADRs.
- Own an accessible semantic-HTML design system; add components with real features and document them in Storybook. Target WCAG 2.2 AA and responsive layouts.
- UI is Swedish; code, domain terminology and documentation are English. Externalize UI strings. No aggregate life scores or guilt-based gamification.
- Separate transport, application use cases, domain rules, persistence and integrations. API contracts are not database models.

## Mandatory workflow

1. Inspect implementation, relevant tests, ADRs and the next roadmap task.
2. Define acceptance criteria and affected privacy boundaries.
3. Write a behavior test and run it to prove the expected failure.
4. Implement the minimum change, refactor, and run relevant regression checks.
5. Verify the complete user-facing flow, accessibility and error states.
6. Update documentation and roadmap with actual results and limitations.

Never weaken tests to hide defects. Write regression tests before bug fixes and characterization tests before untested refactoring. Do not claim unexecuted tests passed. A mockup or isolated API is not a completed product feature.

## Privacy and security

- Authenticate on the server and authorize every workspace/resource operation. Group membership gives no access to personal workspaces.
- Use database constraints and RLS as defense in depth; normal requests must use a non-owner, non-BYPASSRLS role with transaction-local identity context.
- Prevent cross-workspace references and check both reads and writes. Scope caches by user/workspace; clear them and cancel old requests on logout or identity change.
- Snapshot reviews transactionally; never reconstruct historical progress from mutable state.
- Validate input, fail closed, redact logs, and keep secrets and real personal/group data out of source, tests and build artifacts.
- Never enable development authentication in production. Never connect calendars or AI providers without consent.
- All schema changes require reviewed migrations. Preserve data; test upgrades and recovery.

## Delivery

- Repository: https://github.com/marcusgustafsson/life-compass (public, explicitly accepted by the user). Public source does not imply public application data.
- Target: user's own AWS account, eu-north-1. GitHub Actions uses OIDC with narrowly scoped trust and short-lived credentials.
- Do not provision paid resources or deploy production without explicit approval of the concrete plan, cost and changes. Local infrastructure definitions/tests are allowed.
- Keep dev/prod isolated. Protect main with required checks when configured; never bypass failing checks.
- Keep [roadmap](docs/roadmap.md) honest: planned, in progress, blocked, implemented/unverified, completed/verified. Mark completion only with evidence.
- Record significant decisions in docs/adr, retaining superseded history.
- Done means acceptance criteria, TDD, authorization, validation, error states, relevant accessibility, tests, user-flow verification and documentation all satisfied.
