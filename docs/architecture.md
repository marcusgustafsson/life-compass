# Architecture

Status: readiness, design system, accounts/sessions, group membership and workspace overview are locally implemented and verified. Cognito hosting and planning content remain unverified/planned. See [ADR 0001](adr/0001-initial-architecture.md).

## Boundaries

A React SPA calls one Fastify REST API. Domain modules contain application use cases and pure business rules. Persistence adapters use Drizzle/PostgreSQL. Zod schemas describe request/response contracts and generate/validate OpenAPI. Database rows never become public API responses implicitly.

Proposed dependency flow: transport → application → domain; persistence implements application ports. Do not create a repository abstraction for every table. Introduce interfaces only where a use case needs a substitutable boundary.

Create `apps/web`, `apps/api`, `packages/contracts`, `packages/database` and shared configuration in the engineering slice. Introduce design tokens/system with the first real UI primitives. Keep domain logic with its owning module unless there is demonstrated cross-application reuse. Workers and calendar integration packages wait for an actual job/integration.

## State and consistency

TanStack Query owns server state; local React state owns interaction state. Query identity includes authenticated user, workspace, year and relevant filters. Clear identity-dependent caches and cancel in-flight requests on logout. Old requests may not populate a newly selected workspace. Do not persist private query data to browser storage by default.

Use transaction boundaries for multi-row changes, invitation acceptance, milestone updates and review capture. Use optimistic version checks for concurrent editing; return a conflict with reload/reapply options. Goal updates and dashboard invalidation occur after successful commits.

The implemented overview performs a single-statement projection across the actor's personal workspace and current memberships. Both GET endpoints (`/api/overview`, `/api/overview/:id`) run inside the session boundary and `withActor` transaction using the restricted runtime role. Explicit ownership/membership predicates complement RLS; returned summaries include workspace ID, kind, name, role, group ID and current member count, without member identities or personal content. A selected missing/inaccessible workspace returns 404. The combined projection is read-only and cannot be a mutation destination.

`/overview` is combined; `/overview/:id` preserves selected context through history, refresh and sign-in. Query keys include actor/context and consume cancellation signals. Every context switch revalidates choices. Pending revalidation hides old cards and options while retaining native selector focus. Overview queries attempt network reads even when the browser reports offline, so failed authorization checks show a recoverable error instead of paused cached success. A denied selection hides all private labels and evicts other overview contexts before recovery. Existing session/cross-tab identity boundaries cancel requests and clear caches. No authorization data is persisted to browser storage. Content tables and composite workspace/resource references remain obligations of future content modules.

## Authentication

Target Cognito using standards-based OIDC and an established library. Prefer an API-managed session with Secure, HttpOnly, SameSite cookies and server-side token storage. Validate CSRF/origin on state-changing requests, session rotation/revocation and expiry. The implemented adapter uses openid-client and Fastify session/cookie/CSRF/rate-limit plugins; see [ADR 0008](adr/0008-accounts-groups-and-invitations.md) for session and deployment boundaries. Do not implement cryptographic primitives.

Local development uses an explicit fictional-user adapter behind a development-only configuration; production startup rejects that adapter. Authentication and membership authorization are separate boundaries.

## Persistence

PostgreSQL is the source of truth. Use explicit migrations, foreign keys, uniqueness, transactions and row-level authorization. API membership checks plus RLS provide defense in depth. Details are in [domain model](domain-model.md) and [security](security.md).

Historical reviews persist schema-versioned content snapshots. Time-series goal updates are append-only business events, without turning the whole application into an event-sourcing platform.

## Operations and integrations

Use structured redacted logs and request IDs. Readiness reports unavailable dependencies without leaking credentials; liveness does not depend on PostgreSQL. API errors use stable codes and Swedish presentation messages.

Add a transactional outbox only with the first background notification/integration. Jobs recheck current permissions, use idempotency keys and bounded retries with dead-letter handling. External calendar sync is deferred until ownership, deletion, conflicts, cursors and consent have explicit contracts.

Hosting remains a deployment adapter choice; local core development needs no AWS account. See [deployment](deployment.md). Do not deploy from untrusted PR contexts.
