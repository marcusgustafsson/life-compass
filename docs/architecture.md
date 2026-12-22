# Architecture

Status: readiness, design system, accounts/sessions, group membership, workspace overview and core life planning are locally implemented and verified. Annual planning is also verified locally; epic 6.1 everyday planning is independently reviewed and verified locally. Cognito hosting remains unverified/planned. See [ADR 0001](adr/0001-initial-architecture.md).

## Boundaries

A React SPA calls one Fastify REST API. Domain modules contain application use cases and pure business rules. Persistence adapters use Drizzle/PostgreSQL. Zod schemas describe request/response contracts and generate/validate OpenAPI. Database rows never become public API responses implicitly.

Proposed dependency flow: transport → application → domain; persistence implements application ports. Do not create a repository abstraction for every table. Introduce interfaces only where a use case needs a substitutable boundary.

Create `apps/web`, `apps/api`, `packages/contracts`, `packages/database` and shared configuration in the engineering slice. Introduce design tokens/system with the first real UI primitives. Keep domain logic with its owning module unless there is demonstrated cross-application reuse. Workers and calendar integration packages wait for an actual job/integration.

## State and consistency

TanStack Query owns server state; local React state owns interaction state. Query identity includes authenticated user, workspace, year and relevant filters. Clear identity-dependent caches and cancel in-flight requests on logout. Old requests may not populate a newly selected workspace. Do not persist private query data to browser storage by default.

Use transaction boundaries for multi-row changes, invitation acceptance, milestone updates and review capture. Use optimistic version checks for concurrent editing; return a conflict with reload/reapply options. Goal updates and dashboard invalidation occur after successful commits.

The implemented overview performs a single-statement projection across the actor's personal workspace and current memberships. Both GET endpoints (`/api/overview`, `/api/overview/:id`) run inside the session boundary and `withActor` transaction using the restricted runtime role. Explicit ownership/membership predicates complement RLS; returned summaries include workspace ID, kind, name, role, group ID and current member count, without member identities or personal content. A selected missing/inaccessible workspace returns 404. The combined projection is read-only and cannot be a mutation destination.

`/overview` is combined; `/overview/:id` preserves selected context through history, refresh and sign-in. Query keys include actor/context and consume cancellation signals. Every context switch revalidates choices. Pending revalidation hides old cards and options while retaining native selector focus. Overview queries attempt network reads even when the browser reports offline, so failed authorization checks show a recoverable error instead of paused cached success. A denied selection hides all private labels and evicts other overview contexts before recovery. Existing session/cross-tab identity boundaries cancel requests and clear caches. No authorization data is persisted to browser storage. The authenticated shell shares the overview projection with the cards and observes the selected module’s existing authorization query. The account routes use the same authorized summary endpoint. Session revalidation hides the entire member navigation. A local browser preference holds one density flag. Profile updates use the existing session-bound display name command, which retains the original author name on previously shared copies.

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

## Core planning content

Compass items use optimistic versions, archive state and editable type/text fields. Workspace content writes serialize with assessment capture; group membership changes conflict with the content authorization lock. Forced RLS and composite assessment/area foreign keys provide database boundaries. Submitted assessments have immutable entries with recorded area names; runtime grants and a creation-transaction guard prohibit later mutation or append. See [ADR 0009](adr/0009-core-planning-and-selected-copies.md).

Life Wheel snapshots capture area identities, names, descriptions and positions with independently nullable ratings and separate notes. The selected workspace overview reads only the latest date, area titles and ratings. [ADR 0026](adr/0026-life-wheel-dimensions.md) covers area initialization, editing as a new snapshot, privacy and rendering gaps.

The current mission is the single active mission item per workspace. The mission projection returns only its title and description. The history endpoint reads immutable snapshots under the same workspace permissions. See [ADR 0025](adr/0025-canonical-missions.md) for locking, upgrade behavior and history visibility.

Selected sharing copies only explicitly chosen fields and area labels into a currently authorized group. The server compares the expected preview author name with the current profile before publishing; a mismatch requires a new preview. Recipients cannot edit copies. Authors can list/revoke their own copies after leaving, without reading current group information. Group-list reads still require membership.

Private form subtrees remain mounted, hidden and inert during transient revalidation so unsaved in-memory drafts survive. Successful revalidation restores them; actual denial, logout and identity/workspace changes discard the scoped subtree. Reads resume on reconnect. Conflict-reload reads hide content while pending and trigger the privacy reset on denial. No draft or query content is persisted to browser storage.

## Annual planning slice

Annual plan, goal, milestone and review use cases extend the modular content boundary. Workspace locking serializes plan-affecting writes with review capture; all linked plan versions advance on reusable-goal changes. Goal decimals use scaled integer arithmetic before display rounding. Overdue uses the persisted plan time zone and one server date per projection. Browser year routes have actor/workspace/year query keys and cancel old requests on scope changes.

The overview now adds a separate authorized annual-summary projection: real plan links, milestone counts and latest review period. It does not include contribution or conclusion text. A native month-button wheel, timeline and month detail share the same milestone records. Reviews copy explicit DTOs transactionally into immutable JSON; each period can have later recorded revisions. See [ADR 0010](adr/0010-annual-planning-and-recorded-reviews.md).

The annual page consumes `/api/workspaces/:id/plans/:year/view`, a single locked projection containing all visible planning and review data. Its plan version and milestone time-zone/date projection are refreshed together before another capture can be accepted. Independent child caches cannot retain older milestones under a new capture version.

## Everyday planning slice

The standalone goal panel is reused by annual plans and records immutable explicit DTO events. Financial amounts retain exact decimal strings; frequency counts have explicit date intervals. Goal history has an authorized 50-event cursor protocol and refreshes on derived milestone events, not just metadata versions.

Projects/tasks/checklist templates reuse workspace locks and optimistic versions. The single `/api/workspaces/:id/everyday/view` projection returns authorized resources, choices, template state, project counts and one workspace-zone date. Task/project deep links preserve only validated project/goal filters through sign-in. The overview reads a separate authorized count/projection endpoint, with no mixed metric scores. Templates append independent entries under the task version; recurrence and external calendars remain later work. See [ADR 0011](adr/0011-workspace-goals-and-everyday-planning.md).

## Internal calendar

The calendar module resolves local appointments on the server using pinned Temporal support. Explicit contracts distinguish civil dates from instants; API DTOs include authoritative per-day interval lists for lightweight browser overlap checks, including disjoint midnight rollbacks. Display-local endpoints and UTC offsets also come from the server so different browser timezone data cannot reject a valid response. Calendar context supplies server-zone today, bounded views return coherent authorized resources, and direct event reads support conflict reload even when another editor moves an event outside the current period. Actor/workspace/range query keys and retained-but-inert revalidation preserve drafts without treating cached permissions as current access.

Native day/week/month lists and controls reuse the existing design system. The Temporal polyfill is server-only. Recurrence, background materialization and external integrations remain separate modules when their real use cases arrive.
