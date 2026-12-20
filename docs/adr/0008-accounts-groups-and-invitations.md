# ADR 0008: Accounts, groups and invitation links

Date: 2026-12-20. Status: implemented and locally verified; live Cognito and hosting unverified.

## Decision and user choices

Use groups for families, friends and other invited collaborators. One account may belong to several groups. The user chose shareable invitation links without email delivery, read-only sharing of personal content and separately editable group content. This slice implements accounts and membership. Content-specific sharing is still planned with the content modules; membership never grants access to someone's personal workspace.

Each group has one owner, transferable to an existing member. A deferred owner/membership foreign key preserves this invariant. Creation provisions its shared workspace atomically. Members can leave; owners must transfer first. Group deletion and account export/deletion remain future lifecycle work.

Cognito owns real registration, email verification, password recovery and credentials. Use the public OIDC code + PKCE flow through openid-client; no application passwords. Local development uses explicitly fictional `.test` identities without passwords. Configuration rejects disabled/development auth outside development/test. Real Cognito interoperability remains a release check.

## Implementation

Fastify cookie/session/CSRF/rate-limit plugins provide server session primitives. PostgreSQL stores sessions; atomic generation compare-and-set prevents a concurrent old request from replacing rotated state. Expiry is absolute (at most one hour, bounded by the identity token), and logout tombstones prevent late writes from restoring sessions. No refresh/access tokens are persisted. Users sign in again after expiry. Requests use no-store/no-referrer, exact Origin and a session-bound CSRF token for mutations. CSRF state is initialized within the sign-in response before the rotated session is published to other tabs, so concurrent first reads cannot replace each other’s CSRF state. Logging is disabled rather than emitting secret-bearing URLs.

OIDC state, nonce, PKCE verifier and bounded internal return path are held server-side for a maximum ten-minute flow. Issuer + subject identifies accounts; email never merges users. Only validated verified email claims permit invitations. Current stored email is checked again on invitation use. If multiple distinct identities claim the same verified email, both are denied invitation preview/acceptance until the identity records become unambiguous. Identities are never merged. Provisioning is serialized against acceptance with a users-table lock; this deliberately favors correctness over login throughput in the initial single-instance deployment. Provider changes are synchronized at the next login; the application does not claim instantaneous provider-side revocation.

Invitations use random one-use links, seven-day expiry and a stored SHA-256 token index. Only the creation response returns the raw link. Preview and explicit acceptance require a matching verified recipient; invalid, expired, wrong-recipient, revoked and consumed links have the same generic response. Group row locks serialize membership mutations. Startup and readiness reject unexpected/elevated runtime roles, including membership in table/schema-owner roles. Runtime has SELECT/RLS plus narrow mutation functions; it cannot edit memberships or workspace owners directly. SECURITY DEFINER functions have fixed search_path and restricted execution. Tests also use a non-superuser/non-BYPASSRLS migration owner.

## Hosting boundary

No AWS resources are provisioned. Configure a Cognito public app client with authorization-code flow, `openid email profile`, verified email, exact callback `PUBLIC_ORIGIN/auth/callback` and logout `PUBLIC_ORIGIN/account`, plus managed login. Set AUTH_MODE=cognito, NODE_ENV=production, PUBLIC_ORIGIN=https://..., SESSION_SECRET, COGNITO_ISSUER, COGNITO_CLIENT_ID and COGNITO_DOMAIN. The initial adapter supports the standard AWS managed-login domain. Supply secrets outside source/builds.

The local API binds to loopback. HTTPS termination must use a trusted loopback reverse proxy (the only forwarded-address trust currently enabled) or the hosting adapter must explicitly configure its trusted topology. Never trust arbitrary forwarded headers. Route `/api`, `/auth` and `/health` to the API, use SPA fallback for `/account`, `/groups/*` and `/join/*`, disable caching of authenticated responses, and omit/redact invitation and authorization URLs from edge/access logs. The existing frontend-only CDK template does not supply this topology and must not be deployed as a complete application.

Before hosted beta: approve resources/costs, verify live Cognito signup/login/verification/recovery/logout, operational session cleanup/retention, distributed rate limiting for multiple instances, audit without content/secrets, export/deletion, recovery and release accessibility. These are explicit deployment gates, not claims about the local preview.

## Verification

See the [implementation log](../implementation-log.md). Real PostgreSQL tests cover isolation, recipient checks, replay, locks, ownership and sessions; a local OIDC fixture exercises the maintained client, and browser tests cover two-account mobile/desktop journeys. This supersedes family-only terminology and the unimplemented identity status in earlier architecture decisions while preserving their history.

## Browser identity changes

Private queries consume cancellation signals; all pending account requests can be aborted. Login/logout notify other same-origin tabs with a content-free BroadcastChannel message (opaque storage-event fallback). Provider return also sends that notification. Session revalidation hides and unmounts private views, identity keys reset local state, and permission-denied mutations evict/revalidate cached data. A delayed response from before logout cannot restore the old view. Browser storage never contains private query data or invitation links.
